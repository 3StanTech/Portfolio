// The sky, the black hole and the page transition: they stop when a visitor asks, never block
// input, and stay locked to the page.
import { readFileSync, readdirSync } from 'node:fs';
import sharp from 'sharp';
import { CALM, CASES, PHONE, SCRIPT, hold, imageRequests, test, expect, visited, painted } from './site.js';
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
    if (!now.length) throw new Error(`No canvas matches ${selector}`);
    const before = /** @type {any} */ (window).kept ?? now;
    Object.assign(window, { kept: now });
    return Math.max(...now.map((data, k) => {
      let drawn = 0, moved = 0;
      const was = before[k], shift = (/** @type {number} */ p) => Math.max(...[0, 1, 2].map((c) => Math.abs(data[p + c] * data[p + 3] - was[p + c] * was[p + 3]) / 255), Math.abs(data[p + 3] - was[p + 3]));
      for (let p = 0; p < data.length; p += 4) if (data[p + 3] > 60 || was[p + 3] > 60) { drawn++; if (shift(p) > 40) moved++; }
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

/** The styles animating now, by name. @param {Page} page */
const animating = (page) => page.evaluate(() => document.getAnimations().filter((a) => a.timeline instanceof DocumentTimeline && Number(a.effect?.getComputedTiming().duration) > 20).map((a) => /** @type {any} */ (a).animationName ?? /** @type {any} */ (a).transitionProperty));
/** Whether the pictures of every details dialog are single frames, as the browser received them. @param {Page} page */
const moving = async (page) => {
  const files = await page.evaluate(async () => {
  const found = [];
  for (const dialog of /** @type {NodeListOf<HTMLDialogElement>} */ (document.querySelectorAll('dialog.pm'))) {
    dialog.showModal();
    const img = /** @type {HTMLImageElement} */ (dialog.querySelector('.pm-media img'));
    await new Promise((done) => { requestAnimationFrame(() => requestAnimationFrame(done)); });
    await img.decode();
    found.push(img.currentSrc);
    dialog.close();
  }
  return found;
  });
  expect(files.length).toBeGreaterThan(0);
  const frames = await Promise.all(files.map(async (file) => (await sharp(await (await page.request.get(file)).body()).metadata()).pages ?? 1));
  return files.filter((_, i) => frames[i] > 1);
};
/** Whether any project has a picture that moves at all. */
const animated = readdirSync(new URL('../src/content/projects', import.meta.url)).some((file) => /^coverStill:/m.test(readFileSync(new URL(`../src/content/projects/${file}`, import.meta.url), 'utf8')));
const tour = '.rail-tour, .ins-tour';

for (const [what, prepare, ask] of CALM) {
  test(`${what} switched on mid-visit stops everything at once, and off again starts the sky`, async ({ page }) => {
    await prepare(page);
    await visited(page);
    await page.goto('/projects/');
    await ready(page);
    expect(await change(page, moment(page))).toBeGreaterThan(STILL);
    await expect(page.locator(tour)).toHaveAttribute('aria-pressed', 'true');
    if (animated) expect(await moving(page), 'the animated picture plays by default').not.toEqual([]);
    await ask(page, true);
    await expect(page.locator(tour)).toHaveAttribute('aria-pressed', 'false');
    // The one still frame may take a slow machine a moment to draw.
    await expect.poll(() => change(page, moment(page)), { timeout: 3000 }).toBeLessThan(STILL);
    expect(await change(page, moment(page))).toBeLessThan(STILL);
    expect(await moving(page)).toEqual([]);
    // A jump inside the page is a jump, not a glide.
    await page.evaluate(() => { location.hash = '#main'; scrollTo(0, 0); location.hash = `#${document.querySelector('.closer .btn')?.closest('section')?.id || 'contact'}`; document.querySelector('.closer')?.scrollIntoView(); });
    const landed = await page.evaluate(() => scrollY);
    await page.waitForTimeout(200);
    expect(await page.evaluate(() => scrollY)).toBe(landed);
    await ask(page, false);
    await expect.poll(() => change(page, moment(page))).toBeGreaterThan(STILL);
  });

  test(`under ${what} nothing moves by itself and there is no entry cover`, async ({ page }) => {
    const requests = imageRequests(page);
    await prepare(page);
    await page.goto('/404.html');
    await ask(page, true);
    await page.evaluate(() => { sessionStorage.removeItem('bh-visited'); });
    for (const route of ['/', '/projects/']) {
      await page.goto(route);
      expect(await page.evaluate(() => document.documentElement.classList.contains('bh-cover') || Boolean(document.querySelector('.bh-warp')))).toBe(false);
      await ready(page);
      await page.waitForTimeout(600);
      expect(await change(page, moment(page))).toBeLessThan(STILL);
      // The menu, a tab and a dialog all change state without animating.
      await page.getByRole('button', { name: 'check me out' }).press('Enter');
      await painted(page);
      expect(await animating(page), `${route} menu`).toEqual([]);
      await page.keyboard.press('Escape');
      if (route === '/projects/') {
        if (what === 'Save-Data') {
          const phone = page.locator('.is-current .phone');
          expect(await requests(phone), 'no speculative phone capture on a metered connection').toEqual([]);
          await page.locator('.is-current .ins-cover').click({ position: { x: 50, y: 50 } });
          await phone.evaluate((img) => /** @type {HTMLImageElement} */ (img).decode());
          await expect(phone).toBeVisible();
          expect(await requests(phone)).not.toHaveLength(0);
        }
        await page.locator('.is-current [role=tab][aria-selected=false]').click();
        await painted(page);
        expect(await animating(page), 'a tab').toEqual([]);
        await page.locator('.is-current .details').click();
        await painted(page);
        expect(await animating(page), 'a dialog').toEqual([]);
        await page.keyboard.press('Escape');
        expect(await moving(page)).toEqual([]);
      }
      await expect(page.locator(tour)).toHaveAttribute('aria-pressed', 'false');
    }
  });
}

test('a change of connection speed does not pause a tour the visitor started', async ({ page }) => {
  const [, prepare] = CALM[1];
  await prepare(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const route of ['/', '/projects/']) {
    await page.goto(route);
    await page.locator(tour).click();
    await expect(page.locator(tour)).toHaveAttribute('aria-pressed', 'true');
    await page.evaluate(() => { /** @type {any} */ (navigator).connection.dispatchEvent(new Event('change')); });
    await painted(page);
    await expect(page.locator(tour)).toHaveAttribute('aria-pressed', 'true');
  }
});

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
  for (const route of ['/', '/services/', CASES[0]]) {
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
  const lid = (/** @type {Page} */ page) => page.locator('.bh-warp');
  test('a late script only gets the time left in the first second', async ({ page }) => {
    // Pin the arrival to 600ms regardless of CPU speed. The full effect would run to 1300ms.
    const start = new Date(2026, 0, 1);
    await page.clock.install({ time: start });
    await page.clock.pauseAt(new Date(+start + 1000));
    const release = await hold(page, SCRIPT);
    await page.goto('/about/', { waitUntil: 'commit' });
    await page.locator('h1').waitFor({ state: 'attached' });
    await page.clock.fastForward(600);
    release();
    await page.waitForLoadState();
    expect(await lid(page).isVisible(), 'the late arrival started').toBe(true);
    await page.clock.fastForward(390);
    expect(await lid(page).isVisible(), 'arrival still covers the page after its deadline').toBe(false);
  });

  test('never blocks input, ends at once under reduced motion, and leaves nothing behind', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'check me out' }).click();
    await expect(page.locator('.bh-warp')).toBeHidden();
    await page.keyboard.press('Escape');
    await page.locator('.hire').click();
    await page.waitForURL('**/projects/');
    await expect(page.locator('.bh-warp')).toBeHidden();
    await page.goBack();
    await expect(page.locator('h1')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.classList.contains('bh-cover'))).toBe(false);
    // Switched on while the arrival is playing.
    await page.evaluate(() => sessionStorage.clear());
    await page.reload({ waitUntil: 'commit' });
    await expect(lid(page)).toBeVisible();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await painted(page);
    expect(await lid(page).isVisible()).toBe(false);
  });

  test('gives the page back when the next one never comes', async ({ page }) => {
    await visited(page);
    await page.goto('/');
    await page.route('**/projects/', (route) => route.fulfill({ status: 204 })); // the browser stays where it is
    await page.locator('.hire').click();
    await expect(lid(page)).toBeVisible();
    await page.waitForTimeout(1000);
    expect(page.url()).toMatch(/\/$/);
    await expect(lid(page)).toBeHidden({ timeout: 6000 });
    await expect(page.locator('h1')).toBeInViewport();
    expect(await page.evaluate(() => sessionStorage.getItem('bh-arrive')), 'the next page opens plainly').toBe(null);
  });

  for (const [what, prepare, ask] of CALM) {
    test(`${what} switched on while the next page is on its way brings this one back`, async ({ page }) => {
      await prepare(page);
      await visited(page);
      await page.goto('/');
      await page.route('**/projects/', (route) => route.fulfill({ status: 204 }));
      await page.locator('.hire').click();
      await expect(lid(page)).toBeVisible();
      await page.waitForTimeout(700); // the fade is over: plain black
      await ask(page, true);
      await painted(page);
      expect(await lid(page).isVisible()).toBe(false);
      expect(await page.evaluate(() => sessionStorage.getItem('bh-arrive')), 'the next page opens plainly').toBe(null);
    });
  }

  for (const [what, prepare, ask] of CALM) test(`${what} switched on before the script comes stops the page as well`, async ({ page }) => {
    await prepare(page);
    // The page's own limit may not lift the cover first.
    await page.addInitScript(() => { const later = window.setTimeout; window.setTimeout = /** @type {any} */ ((/** @type {any} */ run, /** @type {number} */ ms) => later(run, String(run).includes('bh-cover') ? 60_000 : ms)); });
    const release = await hold(page, SCRIPT);
    await page.goto('/', { waitUntil: 'commit' });
    await expect(page.locator('h1')).toBeAttached();
    await ask(page, true);
    await painted(page);
    expect(await page.evaluate(() => getComputedStyle(document.body, '::after').content), 'the cover is gone').toBe('none');
    release();
    await expect(page.locator('.contact')).toHaveClass(/is-ready/);
    await expect(page.locator(tour)).toHaveAttribute('aria-pressed', 'false');
    await painted(page);
    expect(await animating(page)).toEqual([]);
  });

  test('of two links pressed in a row only the last is followed', async ({ page }) => {
    await visited(page);
    await page.goto('/');
    /** @type {string[]} */
    const asked = [];
    await page.route(/\/(projects|about)\/$/, (route) => { asked.push(new URL(route.request().url()).pathname); return route.fulfill({ status: 204 }); });
    // The home page answers slowly, so the first link has time to act wrongly.
    await page.route(/:\d+\/$/, async (route) => { await new Promise((done) => setTimeout(done, 1000)); await route.continue(); });
    // Clicked without a press, as assistive software does; pressed quickly; held past the end of the
    // fade; and a second link that plays no transition. Done inside the page, in one go, so a busy machine cannot let the fade end first.
    for (const [second, press, held] of /** @type {[string, boolean, number][]} */ ([['/about/', false, 0], ['/about/', true, 0], ['/about/', true, 500], ['/', false, 0], ['/', true, 500]])) {
      await page.goto('/services/');
      asked.length = 0;
      await page.evaluate(async ([to, pressed, ms]) => {
        const wait = (/** @type {number} */ time) => new Promise((done) => setTimeout(done, time)), link = (/** @type {string} */ href) => /** @type {HTMLElement} */ (document.querySelector(`.hdr nav a[href="${href}"]`));
        link('/projects/').click();
        if (pressed) link(String(to)).dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, isPrimary: true }));
        if (ms) await wait(Number(ms));
        link(String(to)).click();
      }, /** @type {[string, boolean, number]} */ ([second, press, held]));
      const what = `${second} ${press ? `pressed for ${held} ms` : 'clicked'}`;
      if (second === '/') await expect(page, what).toHaveURL(/:\d+\/$/); else await expect.poll(() => asked.length, what).toBeGreaterThan(0);
      await page.waitForTimeout(900); // time for the first link to act after all
      expect(asked, what).toEqual(second === '/' ? [] : [second]);
    }
  });

  test('a press while the page opens shows it at once', async ({ page }) => {
    const release = await hold(page, SCRIPT);
    await page.addInitScript(() => { const later = window.setTimeout; window.setTimeout = /** @type {any} */ ((/** @type {any} */ run, /** @type {number} */ ms) => later(run, String(run).includes('bh-cover') ? 60_000 : ms)); });
    await page.goto('/', { waitUntil: 'commit' });
    await expect(page.locator('h1')).toBeAttached();
    await page.mouse.wheel(0, 1);
    await expect.poll(() => page.evaluate(() => getComputedStyle(document.body, '::after').content)).toBe('none');
    release();
    await expect(page.locator('.contact')).toHaveClass(/is-ready/);
    await expect(lid(page)).toBeHidden();
  });

  test('leaving again after a page that never came gets its full time', async ({ page }) => {
    await visited(page);
    await page.goto('/');
    await page.route('**/projects/', (route) => route.fulfill({ status: 204 }));
    await page.locator('.hire').click();
    await page.waitForTimeout(2000);
    await page.locator('.hire').dispatchEvent('click', { button: 0 });
    await page.waitForTimeout(1900); // past the first one's 3 s, not the second's
    await expect(lid(page), 'the first leave must not end the second').toBeVisible({ timeout: 1 });
    await expect(lid(page)).toBeHidden();
  });

  test('a script that comes after the cover has lifted does not cover the page again', async ({ page }) => {
    const release = await hold(page, SCRIPT);
    await page.addInitScript(() => {
      const lids = { seen: 0, bare: 0 };
      Object.assign(window, { lids });
      const look = () => { if (!lids.bare && document.body && getComputedStyle(document.body, '::after').content === 'none') lids.bare = performance.now(); if (document.querySelector('.bh-warp')?.checkVisibility()) lids.seen++; requestAnimationFrame(look); };
      requestAnimationFrame(look);
    });
    await page.goto('/', { waitUntil: 'commit' });
    await expect.poll(() => page.evaluate(() => getComputedStyle(document.body, '::after').content), { message: 'the cover lifts by itself' }).toBe('none');
    await painted(page);
    const bare = await page.evaluate(() => /** @type {any} */ (window).lids.bare);
    expect(bare, 'the page was covered at first').toBeGreaterThan(300);
    expect(bare, 'the cover is gone (ms)').toBeLessThan(1000);
    release();
    await expect(page.locator('.contact')).toHaveClass(/is-ready/);
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => /** @type {any} */ (window).lids.seen), 'frames under the cover').toBe(0);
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

test('a still interior finishes redrawing after the page changes height', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/services/');
  await ready(page);
  // Move the lower rim a long way down without changing the viewport or scrolling.
  const hole = page.locator('.bh-hole');
  const height = () => hole.evaluate((el) => el.clientHeight);
  const before = await height();
  await page.locator('.svc-tiers').evaluate((el) => { el.style.paddingBottom = '2400px'; });
  await expect.poll(height).toBeGreaterThan(before + 2000);
  await page.waitForTimeout(600);
  // A scroll notification with no actual movement must not reveal previously missing stars.
  const redraw = async () => { await page.evaluate(() => window.dispatchEvent(new Event('scroll'))); await painted(page); };
  expect(await change(page, redraw, '.bh-in'), 'the resized interior is already drawn').toBeLessThan(STILL);
});
