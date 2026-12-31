// Home: the hero, the endless work row with its tour, and the folding process rail.
import { CALM, PHONE, test, expect, visited, painted } from './site.js';

test.beforeEach(({ page }) => visited(page));
/** @typedef {import('@playwright/test').Page} Page */

/** The tiles that are fully inside the row, left to right, once it has stopped moving. */
const full = async (/** @type {Page} */ page) => {
  const read = () => page.locator('.rail').evaluate((rail) => ({ at: rail.scrollLeft, names: [...rail.children].filter((li) => { const r = li.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; }).map((li) => li.querySelector('strong')?.textContent ?? '') }));
  // Still for 300 ms with a tile resting in the centre, watched in the page itself: asking from
  // outside again and again takes seconds where the browser draws slowly.
  await page.locator('.rail').evaluate((rail) => new Promise((done) => {
    let last = -1, since = 0;
    const timer = setInterval(() => {
      const mid = rail.clientWidth / 2, off = Math.min(...[...rail.children].map((li) => { const r = li.getBoundingClientRect(); return Math.abs(r.left + r.width / 2 - mid); }));
      if (rail.scrollLeft !== last || off > 3) { last = rail.scrollLeft; since = performance.now(); }
      else if (performance.now() - since > 300) { clearInterval(timer); done(undefined); }
    }, 50);
  }));
  const { names } = await read();
  expect(names.length, 'whole tiles on the screen').toBeGreaterThan(0);
  return names;
};
/** Everything the row holds once, in order. */
const builds = (/** @type {Page} */ page) => page.locator('.rail > li:not([data-rail-copy]) strong').allTextContents();
const playing = (/** @type {Page} */ page) => page.locator('.rail-tour').getAttribute('aria-pressed');

for (const width of [390, 1280, 1440, 1920]) {
  test(`the row opens with the first build leftmost at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    await page.evaluate(() => document.fonts.ready);
    const names = await builds(page);
    expect(names.length).toBeGreaterThan(3);
    expect((await full(page))[0]).toBe(names[0]);
  });
}

test('the row wraps both ways without a gap, and a resize keeps its place', { tag: '@chromium' }, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/');
  const names = await builds(page), first = await full(page);
  const next = page.getByRole('button', { name: 'Next build' }), previous = page.getByRole('button', { name: 'Previous build' });
  await previous.click();
  expect((await full(page))[0]).toBe(names.at(-1));
  await next.click();
  for (let i = 1; i <= names.length; i++) {
    await next.click();
    expect((await full(page))[0], `after ${i} steps`).toBe(names[i % names.length]);
  }
  expect(await full(page)).toEqual(first);
  await page.setViewportSize({ width: 1000, height: 900 });
  await painted(page);
  const off = await page.locator('.rail').evaluate((rail) => { const mid = rail.clientWidth / 2; return Math.min(...[...rail.children].map((li) => { const r = li.getBoundingClientRect(); return Math.abs(r.left + r.width / 2 - mid); })); });
  expect(off, 'a tile sits in the centre').toBeLessThan(3);
});

test('a resize in the middle of a move still arrives at the build it was going to', { tag: '@chromium' }, async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready);
  const centre = () => page.locator('.rail').evaluate((rail) => { const mid = rail.clientWidth / 2, all = [...rail.children].map((li) => { const r = li.getBoundingClientRect(); return { name: li.querySelector('strong')?.textContent, off: Math.abs(r.left + r.width / 2 - mid) }; }); return all.sort((a, b) => a.off - b.off)[0]; });
  const names = await builds(page), from = names.indexOf((await centre()).name ?? '');
  await page.getByRole('button', { name: 'Next build' }).click();
  await page.getByRole('button', { name: 'Next build' }).click();
  await page.setViewportSize({ width: 1000, height: 900 });
  await expect.poll(async () => {
    const at = await centre();
    return at.off < 3 ? at.name : null;
  }, { message: 'centred build after resizing mid-move' }).toBe(names[(from + 2) % names.length]);
});

test('copied tiles stay out of Tab and screen readers but still open their build', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/');
  const names = await builds(page);
  expect(await page.locator('.rail').getByRole('link').count()).toBe(names.length);
  expect(await page.locator('.rail [data-rail-copy] a:not([tabindex="-1"])').count()).toBe(0);
  await page.getByRole('button', { name: 'Previous build' }).click();
  await full(page);
  // A real click on the copy that is on screen, beside the seam.
  await page.locator('.rail').evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  const spot = await page.locator('.rail [data-rail-copy] a').evaluateAll((links) => links.map((a) => ({ name: a.querySelector('strong')?.textContent ?? '', r: a.getBoundingClientRect() })).filter(({ r }) => r.left >= -r.width / 3 && r.right <= innerWidth + r.width / 3).map(({ name, r }) => ({ name, x: Math.max(20, r.left + r.width / 2), y: r.top + r.height / 2 }))[0]);
  expect(spot, 'a copied tile is on screen').toBeTruthy();
  // Where the original tile of that name leads, and that build on show under its own title.
  const to = await page.locator('.rail > li:not([data-rail-copy]) a').filter({ hasText: spot.name }).getAttribute('href') ?? '';
  await page.mouse.click(spot.x, spot.y);
  await expect(page).toHaveURL(new RegExp(`${to.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`));
  await expect(page.locator('.ins-build:visible')).toHaveAttribute('data-slug', to.split('#')[1]);
  await expect(page.locator('.ins-build:visible .ins-title')).toHaveText(spot.name);
});

test.describe('the tour', { tag: '@chromium' }, () => {
  test('moves one build to the right every five seconds and holds under the pointer', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/');
    await page.locator('.rail').scrollIntoViewIfNeeded();
    const names = await builds(page);
    await expect.poll(async () => (await full(page))[0], { timeout: 9000 }).toBe(names[1]);
    await page.locator('.works-head h2').hover();
    const held = (await full(page))[0];
    await page.waitForTimeout(5600);
    expect((await full(page))[0]).toBe(held);
    expect(await playing(page), 'a hold is not a pause').toBe('true');
  });

  test('keeps holding for the pointer after keyboard focus has left', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/');
    await page.locator('.works-head h2').hover();
    await page.locator('.rail-tour').focus();
    await page.locator('.rail-tour').evaluate((el) => el.blur());
    const held = (await full(page))[0];
    await page.waitForTimeout(5600);
    expect((await full(page))[0]).toBe(held);
  });

  test('stops for a visitor who browses, not for one who scrolls past', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/');
    const wheel = (/** @type {number} */ deltaX, /** @type {number} */ deltaY) => page.locator('.rail').evaluate((el, [x, y]) => { el.dispatchEvent(new WheelEvent('wheel', { bubbles: true, deltaX: x, deltaY: y })); }, [deltaX, deltaY]);
    await wheel(2, 90);
    expect(await playing(page)).toBe('true');
    await wheel(60, 4);
    expect(await playing(page)).toBe('false');
    await page.locator('.rail-tour').click();
    expect(await playing(page)).toBe('true');
    await page.getByRole('button', { name: 'Next build' }).click();
    expect(await playing(page)).toBe('false');
  });

  test('starts paused under reduced motion and stops when it is switched on mid-visit', async ({ page }) => {
    await page.goto('/');
    expect(await playing(page)).toBe('true');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect.poll(() => playing(page)).toBe('false');
    await page.reload();
    expect(await playing(page)).toBe('false');
    await expect(page.locator('.rail-tour .i-play')).toBeVisible();
    // Motion back on after a still start: the button must still show an icon.
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    expect(await page.locator('.rail-tour svg').evaluateAll((all) => all.filter((svg) => svg.getBoundingClientRect().width > 0).length)).toBe(1);
  });
});

test('a slide under way ends at its tile the moment motion is switched off', { tag: '@chromium' }, async ({ page }) => {
  const [, prepare] = CALM[1];
  await prepare(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/');
  const names = await builds(page);
  await full(page);
  // All in one go, so the slide has only just begun however slow the machine is.
  const { from, at } = await page.locator('.rail').evaluate((rail) => {
    const next = /** @type {HTMLElement} */ (document.querySelector('.paddle[data-dir="1"]')), start = rail.scrollLeft;
    next.click(); next.click();
    /** @type {any} */ (window).meter(true);
    return { from: start, at: rail.scrollLeft };
  });
  expect(at).toBeGreaterThan(from);
  expect((await full(page))[0]).toBe(names[2]);
  expect(await page.locator('.rail').evaluate((rail) => rail.scrollLeft), 'it was there at once').toBe(at);
});

test('whole tiles are never faded', { tag: '@chromium' }, async ({ page }) => {
  for (const width of [390, 768, 1080, 1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    await full(page);
    const { fade, first, dim } = await page.locator('.rail').evaluate((rail) => {
      // The mask's own length, worked out by the browser, and each whole tile's own strength.
      const probe = rail.appendChild(document.createElement('i')); probe.style.cssText = 'position: absolute; width: var(--fade)';
      const wide = probe.getBoundingClientRect().width; probe.remove();
      const whole = [...rail.children].filter((li) => { const r = li.getBoundingClientRect(); return r.left >= -1 && r.right <= innerWidth + 1; });
      return { fade: wide, first: Math.min(...whole.map((li) => li.getBoundingClientRect().left)), dim: Math.min(...whole.map((li) => Number(getComputedStyle(/** @type {Element} */ (li.firstElementChild)).opacity))) };
    });
    expect(fade, `at ${width}px, the first whole tile starts at ${first}`).toBeLessThanOrEqual(first + 1);
    expect(dim, `at ${width}px`).toBeGreaterThan(0.98);
  }
});

test.describe('on a phone', () => {
  test.use(PHONE);
  test('tapping Play starts the tour although the button keeps focus', { tag: '@chromium' }, async ({ page }) => {
    await page.goto('/');
    await page.locator('.rail').scrollIntoViewIfNeeded();
    await page.getByRole('button', { name: 'Next build' }).tap();
    expect(await playing(page)).toBe('false');
    const before = (await full(page))[0];
    await page.locator('.rail-tour').tap();
    expect(await playing(page)).toBe('true');
    await expect.poll(async () => (await full(page))[0], { timeout: 9000 }).not.toBe(before);
  });

  for (const [width, height] of [[320, 568], [360, 780], [390, 844]]) {
    test(`Email me is on the first screen at ${width} x ${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto('/');
      await page.evaluate(() => document.fonts.ready);
      const box = await page.locator('.hero').getByRole('link', { name: 'Email me' }).boundingBox();
      expect(box && box.y + box.height).toBeLessThanOrEqual(height);
    });
  }
});

test('the process rail draws with the scroll and is fully drawn once motion is off', { tag: '@chromium' }, async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  /** How much of the line is drawn, as the browser has it on screen now: 0 to 1 for each stretch. */
  const drawn = () => page.locator('.prail .pline').evaluateAll((all) => all.reduce((sum, el) => sum + Number(getComputedStyle(el, '::after').scale.split(' ')[0].replace('none', '1')), 0) / all.length);
  const place = (/** @type {number} */ share) => page.locator('.prail').evaluate((el, s) => scrollTo({ top: el.getBoundingClientRect().top + scrollY - s * innerHeight, behavior: 'instant' }), share);
  await place(0.9);
  await expect.poll(drawn, 'as it comes into view').toBeLessThan(0.05);
  await place(0.6);
  await expect.poll(drawn, 'half way').toBeGreaterThan(0.3);
  expect(await drawn()).toBeLessThan(0.8);
  await place(0.3);
  await expect.poll(drawn, 'once it is up').toBeGreaterThan(0.99);
  await place(0.9);
  await expect.poll(drawn, 'and back').toBeLessThan(0.05);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect.poll(drawn, 'without motion').toBe(1);
});
