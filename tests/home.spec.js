// Home: the hero, the endless work row with its tour, and the folding process rail.
import { PHONE, test, expect, visited, painted } from './site.js';

test.beforeEach(({ page }) => visited(page));
/** @typedef {import('@playwright/test').Page} Page */

/** The tiles that are fully inside the row, left to right, once it has stopped moving. */
const full = async (/** @type {Page} */ page) => {
  const read = () => page.locator('.rail').evaluate((rail) => [...rail.children].filter((li) => { const r = li.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; }).map((li) => /** @type {Element} */ (li.querySelector('strong')).textContent));
  let last = '';
  await expect.poll(async () => { const now = JSON.stringify(await read()), same = now === last; last = now; return same; }, { intervals: [250], timeout: 15_000 }).toBe(true);
  return read();
};
/** Everything the row holds once, in order. */
const builds = (/** @type {Page} */ page) => page.locator('.rail > li:not([data-rail-copy]) strong').allTextContents();
const playing = (/** @type {Page} */ page) => page.locator('.rail-tour').getAttribute('aria-pressed');

for (const width of [390, 1280, 1440, 1920]) {
  test(`the row opens with the first build leftmost at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    await page.evaluate(() => document.fonts.ready);
    expect((await full(page))[0]).toBe((await builds(page))[0]);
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
  await full(page);
  const at = await centre();
  expect(at.name).toBe(names[from + 2]);
  expect(at.off).toBeLessThan(3);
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
  const spot = await page.locator('.rail [data-rail-copy] a').evaluateAll((links) => { const r = links.map((a) => a.getBoundingClientRect()).find((b) => b.left >= -b.width / 3 && b.right <= innerWidth + b.width / 3); return r && { x: Math.max(20, r.left + r.width / 2), y: r.top + r.height / 2 }; });
  expect(spot, 'a copied tile is on screen').toBeTruthy();
  if (spot) await page.mouse.click(spot.x, spot.y);
  await page.waitForURL(/\/projects\/#./);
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
  const drawn = () => page.locator('.prail').evaluate((el) => getComputedStyle(el).getPropertyValue('--p').trim());
  expect(Number(await drawn())).toBeLessThan(1);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect.poll(drawn).toBe('1');
});
