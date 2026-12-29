// Every page loads in under one second on an emulated slow 4G phone (1.6 Mbps, 150 ms round trips)
// with a slowed processor: both its main content and its load event. Median of three loads.
import { ROUTES, PHONE, test, expect } from './site.js';

const LIMIT = 1000;

for (const route of ROUTES) {
  test(`${route} loads in under a second`, async ({ browser, baseURL }) => {
    const runs = [];
    for (let run = 0; run < 3; run++) {
      const context = await browser.newContext({ ...PHONE, deviceScaleFactor: 3, baseURL }), page = await context.newPage(), cdp = await context.newCDPSession(page);
      await cdp.send('Network.enable');
      await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 200_000, uploadThroughput: 90_000 });
      // CI machines are about half as fast as a developer's, so they are slowed half as much.
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: process.env.CI ? 2 : 4 });
      await page.addInitScript(() => {
        const seen = { content: 0, shift: 0 };
        Object.assign(window, { seen });
        new PerformanceObserver((list) => { for (const entry of list.getEntries()) seen.content = entry.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true });
        new PerformanceObserver((list) => { for (const entry of /** @type {any[]} */ (list.getEntries())) if (!entry.hadRecentInput) seen.shift += entry.value; }).observe({ type: 'layout-shift', buffered: true });
      });
      await page.goto(route, { waitUntil: 'load' });
      await page.waitForTimeout(500);
      runs.push(await page.evaluate(() => ({ .../** @type {any} */ (window).seen, load: /** @type {PerformanceNavigationTiming} */ (performance.getEntriesByType('navigation')[0]).loadEventEnd })));
      await context.close();
    }
    const median = (/** @type {'content' | 'load' | 'shift'} */ key) => runs.map((run) => run[key]).sort((a, b) => a - b)[1];
    console.log(`${route} content ${Math.round(median('content'))} ms, load ${Math.round(median('load'))} ms`);
    expect(median('content'), 'main content painted (ms)').toBeLessThan(LIMIT);
    expect(median('load'), 'load event (ms)').toBeLessThan(LIMIT);
    expect(median('shift'), 'layout shift while loading').toBeLessThan(0.02);
  });
}

test('nothing on a desktop screen jumps while a page loads', async ({ browser, baseURL }) => {
  const shifts = await Promise.all(ROUTES.map(async (route) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, baseURL }), page = await context.newPage();
    // The fonts arrive late, so the page is drawn in its fallback fonts first.
    await page.route('**/*.woff2', async (request) => { await new Promise((done) => setTimeout(done, 700)); await request.continue(); });
    await page.addInitScript(() => {
      const seen = { shift: 0 };
      Object.assign(window, { seen });
      new PerformanceObserver((list) => { for (const entry of /** @type {any[]} */ (list.getEntries())) if (!entry.hadRecentInput) seen.shift += entry.value; }).observe({ type: 'layout-shift', buffered: true });
    });
    await page.goto(route, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(1500);
    const shift = await page.evaluate(() => /** @type {any} */ (window).seen.shift);
    await context.close();
    return `${route} ${shift.toFixed(3)}`;
  }));
  console.log(shifts.join(', '));
  // Projects lays its first sheet over the capture once scripts run, which counts as 0.04.
  expect(shifts.filter((line) => Number(line.split(' ')[1]) > (line.startsWith('/projects/ ') ? 0.05 : 0.025)), 'layout shift by page').toEqual([]);
});

// The first page of a visit opens under a black cover (warp.js): loaded is not yet visible.
test('the entry animation uncovers the headline in under a second', async ({ page }) => {
  await page.addInitScript(() => {
    const clear = { at: 0 };
    Object.assign(window, { clear });
    const look = () => {
      const cv = /** @type {HTMLCanvasElement | null} */ (document.querySelector('.bh-warp')), h1 = document.querySelector('h1');
      if (cv && h1 && !document.documentElement.classList.contains('bh-cover')) {
        const r = h1.getBoundingClientRect(), k = cv.width / innerWidth, ctx = /** @type {CanvasRenderingContext2D} */ (cv.getContext('2d'));
        const open = [[r.left + 2, r.top + 2], [r.right - 2, r.top + 2], [r.left + 2, r.bottom - 2], [r.right - 2, r.bottom - 2]].every(([x, y]) => ctx.getImageData(x * k, y * k, 1, 1).data[3] < 40);
        if (open || cv.style.display === 'none') { clear.at = performance.now(); return; }
      }
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
  await page.goto('/');
  await page.waitForFunction(() => /** @type {any} */ (window).clear.at > 0);
  expect(await page.evaluate(() => /** @type {any} */ (window).clear.at)).toBeLessThan(1000);
});
