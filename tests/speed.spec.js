// Every page loads in under one second on an emulated slow 4G phone (1.6 Mbps, 150 ms round trips)
// with a slowed processor: its main content, its load event, and its headline out from under the
// entry animation a first visit opens with. Each of three loads must make it, not their average
// (a set with a slow one is taken once more, playwright.config.js).
import { ROUTES, PHONE, test, expect } from './site.js';

const LIMIT = 1000;

/** Notes when content is painted and how far it jumps. */
const watch = () => {
  const seen = { content: 0, shift: 0 };
  Object.assign(window, { seen });
  new PerformanceObserver((list) => { for (const entry of list.getEntries()) seen.content = entry.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true });
  new PerformanceObserver((list) => { for (const entry of /** @type {any[]} */ (list.getEntries())) if (!entry.hadRecentInput) seen.shift += entry.value; }).observe({ type: 'layout-shift', buffered: true });
};

/** Notes when the headline can be read: the page opens under a black cover (fx.css), then under the
 *  animation's canvas (warp.js). Reading that canvas slows the page, so these are loads of their own,
 *  on a plain screen: CI has no graphics chip, and filling a sharp phone's canvas there takes 100 ms a frame. */
const lookout = () => {
  const look = () => {
    const h1 = document.querySelector('h1'), r = h1?.getBoundingClientRect(), cv = /** @type {HTMLCanvasElement | null} */ (document.querySelector('.bh-warp'));
    const shown = h1?.textContent?.trim() && h1.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && [...h1.querySelectorAll('.w')].every((word) => word.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && Number(getComputedStyle(word).filter.match(/blur\(([\d.]+)/)?.[1] ?? 0) < 3) && r && r.width > 0 && r.height > 20 && r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth;
    if (shown && document.readyState !== 'loading' && !document.documentElement.classList.contains('bh-cover')) {
      const k = cv ? cv.width / innerWidth : 1, ctx = cv?.checkVisibility() ? cv.getContext('2d') : null;
      const over = ctx ? [[r.left + 2, r.top + 2], [r.right - 2, r.top + 2], [r.left + 2, r.bottom - 2], [r.right - 2, r.bottom - 2]].map(([x, y]) => ctx.getImageData(x * k, y * k, 1, 1).data[3]) : [0];
      if (Math.max(...over) < 40) { Object.assign(window, { headline: performance.now() }); return; }
    }
    requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
};

// The first page a fresh browser opens also pays for starting the browser: that one is not counted.
test.beforeAll(async ({ browser, baseURL }) => { const context = await browser.newContext({ ...PHONE, baseURL }); await (await context.newPage()).goto('/404.html'); await context.close(); });

for (const route of ROUTES) {
  test(`${route} loads in under a second`, async ({ browser, baseURL }) => {
    const visit = async (/** @type {() => void} */ script, sharpness = 3) => {
      const context = await browser.newContext({ ...PHONE, deviceScaleFactor: sharpness, baseURL }), page = await context.newPage(), cdp = await context.newCDPSession(page);
      await cdp.send('Network.enable');
      await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 200_000, uploadThroughput: 90_000 });
      // CI machines are about half as fast as a developer's, so they are slowed half as much.
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: process.env.CI ? 2 : 4 });
      await page.addInitScript(script);
      return { page, close: () => context.close() };
    };
    /** @type {Record<string, number[]>} */
    const took = { content: [], load: [], headline: [] }, shifts = [];
    for (let run = 0; run < 3; run++) {
      const { page, close } = await visit(watch);
      await page.goto(route, { waitUntil: 'networkidle' });
      const seen = await page.evaluate(() => ({ .../** @type {any} */ (window).seen, load: /** @type {PerformanceNavigationTiming} */ (performance.getEntriesByType('navigation')[0]).loadEventEnd }));
      took.content.push(seen.content); took.load.push(seen.load); shifts.push(seen.shift);
      await close();
    }
    for (let run = 0; run < 2; run++) {
      const { page, close } = await visit(lookout, 1);
      await page.goto(route);
      took.headline.push(Number(await page.waitForFunction(() => /** @type {any} */ (window).headline).then((at) => at.jsonValue())));
      await close();
    }
    console.log(`${route} ${Object.entries(took).map(([what, all]) => `${what} ${all.map(Math.round).join('/')} ms`).join(', ')}`);
    for (const [what, all] of Object.entries(took)) for (const ms of all) {
      expect(ms, `${what} was measured`).toBeGreaterThan(0);
      expect(ms, `${what} (ms)`).toBeLessThan(LIMIT);
    }
    expect(Math.max(...shifts), 'layout shift while loading').toBeLessThan(0.02);
  });
}

for (const route of ROUTES) {
  test(`${route} never jumps while it loads on a desktop screen`, async ({ browser, baseURL }) => {
    // A tall window, so more than the first screen counts.
    const context = await browser.newContext({ viewport: { width: 1440, height: 1400 }, baseURL }), page = await context.newPage();
    // The script and then the fonts arrive late, so the page is drawn without either first.
    const late = new Set();
    const hold = (/** @type {string} */ files, /** @type {number} */ ms) => page.route(files, async (request) => { late.add(files); await new Promise((done) => setTimeout(done, ms)); await request.continue(); });
    await hold('**/_astro/Base*.js', 400);
    await hold('**/*.woff2', 800);
    await page.addInitScript(watch);
    await page.goto(route, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(700); // the last thing that moves by itself is the entry animation
    const shift = await page.evaluate(() => /** @type {any} */ (window).seen.shift);
    await context.close();
    console.log(`${route} shift ${shift.toFixed(3)}`);
    expect(late.size, 'the script and the fonts were held back').toBe(2);
    // The stand-in fonts are measured against Arial; Linux, which CI uses, has only a lookalike.
    expect(shift, 'layout shift').toBeLessThan(process.env.CI ? 0.05 : 0.02);
  });
}
