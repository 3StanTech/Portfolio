// The sky, the black hole and the page transition: they stop when a visitor asks, never block
// input, and stay locked to the page.
import { PHONE, test, expect, visited, painted } from './site.js';
/** @typedef {import('@playwright/test').Page} Page */

/** How much the sky and the hole change while `act` runs: the largest share of any canvas's drawn
 *  pixels that differ clearly. The browser may redraw the same frame with slightly different edges,
 *  so this is a share, not an exact comparison. @param {Page} page @param {() => Promise<unknown>} act @param {string} [which] @param {number} [rows] */
const change = async (page, act, which = 'canvas.sky, canvas.bh-in, canvas.bh-rim', rows = 1e4) => {
  const keep = () => page.evaluate(([selector, height]) => {
    const now = [...document.querySelectorAll(String(selector))].map((el) => {
      const cv = /** @type {HTMLCanvasElement} */ (el), copy = document.createElement('canvas');
      copy.width = Math.max(1, cv.width); copy.height = Math.max(1, Math.min(cv.height, Number(height)));
      const ctx = /** @type {CanvasRenderingContext2D} */ (copy.getContext('2d', { willReadFrequently: true }));
      if (cv.width && cv.height) ctx.drawImage(cv, 0, 0);
      return ctx.getImageData(0, 0, copy.width, copy.height).data;
    });
    const before = /** @type {any} */ (window).kept ?? now;
    Object.assign(window, { kept: now });
    return Math.max(...now.map((data, k) => {
      let drawn = 0, moved = 0;
      for (let p = 3; p < data.length; p += 4) { const a = data[p], b = before[k][p]; if (a > 60 || b > 60) { drawn++; if (Math.abs(a - b) > 40) moved++; } }
      return drawn ? moved / drawn : 0;
    }));
  }, [which, rows]);
  await keep();
  await act();
  return keep();
};
const moment = (/** @type {Page} */ page) => () => page.waitForTimeout(400);
/** Between redrawing one frame (under 1%) and any real movement (over 20%). */
const STILL = 0.05;
const ready = (/** @type {Page} */ page) => expect(page.locator('.bh-layer')).toBeAttached();

test('the sky moves, and stops the moment reduced motion is switched on', async ({ page }) => {
  await visited(page);
  await page.goto('/');
  await ready(page);
  expect(await change(page, moment(page))).toBeGreaterThan(STILL);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForTimeout(100);
  expect(await change(page, moment(page))).toBeLessThan(STILL);
});

for (const [what, setup] of /** @type {[string, (page: Page) => Promise<void>][]} */ ([
  ['reduced motion', (page) => page.emulateMedia({ reducedMotion: 'reduce' })],
  ['Save-Data', (page) => page.addInitScript(() => { Object.defineProperty(navigator, 'connection', { value: { saveData: true } }); }).then(() => {})],
])) {
  test(`under ${what} nothing moves by itself and there is no entry cover`, async ({ page }) => {
    await setup(page);
    for (const route of ['/', '/projects/']) {
      await page.goto(route);
      expect(await page.evaluate(() => document.documentElement.classList.contains('bh-cover') || Boolean(document.querySelector('.bh-warp')))).toBe(false);
      await ready(page);
      await page.waitForTimeout(600);
      expect(await change(page, moment(page))).toBeLessThan(STILL);
      // The menu, a dialog and a tab all change state without animating.
      await page.getByRole('button', { name: 'check me out' }).press('Enter');
      if (route === '/projects/') await page.locator('dialog.pm').first().evaluate((el) => /** @type {HTMLDialogElement} */ (el).showModal());
      await painted(page);
      const running = await page.evaluate(() => document.getAnimations().filter((a) => a.timeline instanceof DocumentTimeline && Number(a.effect?.getComputedTiming().duration) > 20).map((a) => /** @type {any} */ (a).animationName ?? /** @type {any} */ (a).transitionProperty));
      expect(running, route).toEqual([]);
      expect(await page.locator('.rail-tour, .ins-tour').first().getAttribute('aria-pressed')).toBe('false');
    }
  });
}

test('under reduced motion the stars hold still while the page scrolls', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/projects/');
  await ready(page);
  await page.waitForTimeout(400);
  const scrolled = async () => {
    await page.evaluate(() => scrollTo({ top: 300, behavior: 'instant' })); // no rim is on screen here
    await painted(page); await painted(page);
  };
  expect(await change(page, scrolled, '.sky')).toBeLessThan(STILL);
});

test('the interior falls to one point fixed in the page, wherever you scroll', async ({ page }) => {
  await visited(page);
  // Each star is drawn from its point along the line to the centre, so two tails give the centre.
  await page.addInitScript(() => {
    /** @type {number[][]} */
    const tails = [];
    Object.assign(window, { tails });
    const line = CanvasRenderingContext2D.prototype.lineTo, move = CanvasRenderingContext2D.prototype.moveTo;
    /** @type {[number, number]} */
    let from = [0, 0];
    CanvasRenderingContext2D.prototype.moveTo = function (x, y) { from = [x, y]; return move.call(this, x, y); };
    CanvasRenderingContext2D.prototype.lineTo = function (x, y) { if (this.canvas.className === 'bh-in') tails.push([...from, x, y, scrollY]); return line.call(this, x, y); };
  });
  for (const route of ['/', '/services/', '/projects/fundsicles/']) {
    await page.goto(route);
    await ready(page);
    const centre = async (/** @type {number} */ share) => {
      await page.evaluate((s) => scrollTo({ top: s * (document.documentElement.scrollHeight - innerHeight), behavior: 'instant' }), share);
      await page.waitForTimeout(500);
      return page.evaluate(async () => {
        const all = /** @type {any} */ (window).tails; all.length = 0;
        await new Promise((done) => { requestAnimationFrame(() => requestAnimationFrame(done)); });
        // Least squares: the point nearest to every tail's line, in page coordinates.
        let a = 0, b = 0, c = 0, p = 0, q = 0;
        for (const [x0, y0, x1, y1, sy] of all) { const dx = x1 - x0, dy = y1 - y0, n = Math.hypot(dx, dy); if (n < 2) continue; const nx = -dy / n, ny = dx / n, d = nx * x0 + ny * (y0 + sy); a += nx * nx; b += nx * ny; c += ny * ny; p += nx * d; q += ny * d; }
        const det = a * c - b * b;
        return { x: (c * p - b * q) / det, y: (a * q - b * p) / det };
      });
    };
    const box = await page.locator('.bh-hole').evaluate((el) => { const r = el.getBoundingClientRect(); return { x: innerWidth / 2, y: r.top + scrollY + r.height / 2 }; });
    for (const share of [0.3, 0.5, 0.7]) {
      const at = await centre(share);
      expect(Math.abs(at.x - box.x) + Math.abs(at.y - box.y), `${route} at ${share * 100}%`).toBeLessThan(6);
    }
  }
});

test('the rims scroll with the page and nothing reads layout while drawing', async ({ page }) => {
  await visited(page);
  await page.addInitScript(() => {
    const count = { reads: 0 };
    Object.assign(window, { count });
    const rect = Element.prototype.getBoundingClientRect;
    Element.prototype.getBoundingClientRect = function () { count.reads++; return rect.call(this); };
    const style = window.getComputedStyle;
    window.getComputedStyle = (...args) => { count.reads++; return style.apply(window, args); };
  });
  await page.goto('/about/');
  await ready(page);
  await page.waitForTimeout(1500);
  const reads = await page.evaluate(async () => { const { count } = /** @type {any} */ (window); count.reads = 0; await new Promise((done) => setTimeout(done, 1000)); return count.reads; });
  expect(reads, 'layout and style reads in a second at rest').toBeLessThan(5);
  const rim = page.locator('.bh-rim'), before = await rim.evaluate((el) => el.getBoundingClientRect().top);
  await page.evaluate(() => scrollTo({ top: 400, behavior: 'instant' }));
  expect(await rim.evaluate((el) => el.getBoundingClientRect().top)).toBeCloseTo(before - 400, 0);
});

test.describe('the page transition', () => {
  test('never blocks input, ends at once under reduced motion, and leaves nothing behind', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'check me out' }).click({ timeout: 1500 });
    await expect(page.locator('.bh-warp')).toBeHidden();
    await page.keyboard.press('Escape');
    await page.locator('.hire').click();
    await page.waitForURL('**/projects/');
    await expect(page.locator('.bh-warp')).toBeHidden();
    await page.goBack();
    await expect(page.locator('h1')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.classList.contains('bh-cover'))).toBe(false);
    await page.evaluate(() => sessionStorage.clear());
    await page.reload();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(page.locator('.bh-warp')).toBeHidden({ timeout: 300 });
  });
});

test('glass turns solid when a visitor asks for less transparency', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'only Chromium can emulate the setting');
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-transparency', value: 'reduce' }] });
  await page.goto('/projects/');
  const clear = await page.locator('.glass[data-kind="dark"]').evaluateAll((all) => all.filter((el) => { const s = getComputedStyle(el), alpha = Number(s.backgroundColor.match(/[/,]\s*([\d.]+)\)$/)?.[1] ?? 1); return s.backdropFilter !== 'none' || alpha < 0.9; }).map((el) => el.className));
  expect(clear).toEqual([]);
});

test.describe('on a phone', () => {
  test.use(PHONE);
  test('a toolbar showing or hiding never re-places the stars', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await ready(page);
    await page.waitForTimeout(400);
    const shorter = async () => { await page.setViewportSize({ width: 390, height: 760 }); await painted(page); await painted(page); };
    expect(await change(page, shorter, '.sky', 300)).toBeLessThan(STILL);
  });
});
