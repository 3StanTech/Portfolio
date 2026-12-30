// What a visitor gets when part of the site does not arrive or a browser feature is missing.
// The console-error rule in site.js is off here: some of these failures are the point.
import { test, expect } from '@playwright/test';
import sharp from 'sharp';
import { PHONE, ROUTES, SCRIPT, hold, painted } from './site.js';
/** @typedef {import('@playwright/test').Page} Page */

/** Main content that is invisible, or controls that would do nothing. */
const state = () => {
  const seen = (/** @type {Element} */ el) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && el.getBoundingClientRect().height > 1;
  return {
    hidden: [...document.querySelectorAll('main :is(h1, h2, h3, p, li, dd, blockquote)')].filter((el) => !el.closest('[aria-hidden="true"], dialog, [role="tablist"]') && !seen(el) && (el.textContent ?? '').trim()).map((el) => (el.textContent ?? '').trim().slice(0, 40)),
    dead: [...document.querySelectorAll('button')].filter((el) => !el.closest('dialog') && seen(el)).map((el) => el.getAttribute('aria-label') ?? el.textContent),
    contact: [...document.querySelectorAll('.hdr a[href^="mailto:"]')].some(seen), links: [...document.querySelectorAll('.hdr nav a')].filter(seen).length,
    wide: document.documentElement.scrollWidth - innerWidth,
  };
};

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  for (const route of ROUTES) {
    test(`${route} shows everything`, async ({ page }) => {
      for (const width of [320, 1280]) {
        await page.setViewportSize({ width, height: 800 });
        await page.goto(route);
        const now = await page.evaluate(state);
        expect(now, `at ${width}px`).toMatchObject({ hidden: [], dead: [], contact: true });
        expect(now.links).toBeGreaterThanOrEqual(3);
        expect(now.wide).toBeLessThanOrEqual(0);
      }
    });
  }
});

test.describe('without JavaScript, on a phone', () => {
  test.use({ ...PHONE, javaScriptEnabled: false });
  test('Projects downloads only the pictures it shows', async ({ page }) => {
    let bytes = 0;
    page.on('response', async (response) => { if (response.request().resourceType() === 'image') bytes += Number(response.headers()['content-length'] ?? 0); });
    await page.goto('/projects/', { waitUntil: 'networkidle' });
    expect(await page.locator('.ins-build img:visible').count()).toBe(await page.locator('.ins-build').count());
    expect(bytes, 'bytes of pictures').toBeGreaterThan(50_000);
    expect(bytes, 'bytes of pictures').toBeLessThan(400_000);
  });
});

test('between 961 and 1079 pixels the sheet has its final height before the script comes', async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 1400 });
  const release = await hold(page, SCRIPT);
  await page.goto('/projects/', { waitUntil: 'commit' });
  const height = () => page.locator('.ins-panel').evaluate((el) => Math.round(el.getBoundingClientRect().height));
  await page.locator('.ins-body:visible').waitFor();
  const before = await height();
  release();
  await expect(page.locator('.ins')).toHaveClass(/is-ready/);
  await page.evaluate(() => document.fonts.ready);
  await painted(page); await painted(page);
  expect(Math.abs(await height() - before), 'pixels it grew by').toBeLessThanOrEqual(4);
});

test('blocked script files leave a page that works', async ({ page }) => {
  await page.route('**/_astro/*.js', (route) => route.abort());
  // The brightest pixel of the headline, as drawn: under the black cover there is none.
  const lit = async () => { const { channels } = await sharp(await page.locator('h1').screenshot()).stats(); return Math.max(...channels.slice(0, 3).map((c) => c.max)); };
  for (const route of ['/projects/#fundsicles', '/services/', '/']) {
    await page.goto(route);
    await expect.poll(lit, { message: 'the entry cover lifts by itself' }).toBeGreaterThan(200);
    await expect.poll(() => page.evaluate(state), { message: route }).toMatchObject({ hidden: [], dead: [], contact: true });
  }
  await page.goto('/projects/#fundsicles');
  await expect(page.locator('.ins-build#fundsicles')).toBeInViewport();
});

for (const [where, size] of /** @type {const} */ ([['a phone', PHONE], ['a desktop', { viewport: { width: 1280, height: 800 } }]])) {
  test.describe(`while the script is on its way, on ${where}`, () => {
    test.use(size);
    test('picking a project shows it at once and keeps it when the script comes', async ({ page }) => {
      const release = await hold(page, SCRIPT);
      await page.goto('/projects/', { waitUntil: 'commit' });
      const rows = page.locator('.ins-pick'), last = rows.last(), build = page.locator('.ins-build').last();
      await expect(build, 'one build at a time').toBeHidden();
      // Its place in the panel: a build shown early must not move when the script comes.
      const place = () => build.evaluate((el) => Math.round(el.getBoundingClientRect().top - /** @type {Element} */ (el.closest('.ins-panel')).getBoundingClientRect().top));
      await last.click();
      await painted(page); await painted(page);
      // The wait gives way to the stacked builds after 3 s, on a machine that took that long.
      const early = await page.evaluate(() => ({ waiting: document.documentElement.classList.contains('js-wait'), shown: [...document.querySelectorAll('.ins-build')].filter((el) => el.checkVisibility()).map((el) => el.id) }));
      if (early.waiting) {
        expect(early.shown, 'on show before the script').toEqual([await build.getAttribute('id')]);
        expect(await place(), 'its place in the panel').toBe(0);
      }
      await expect(build.locator('.ins-cover')).toBeInViewport({ ratio: 0.5 });
      release();
      await expect(page.locator('.ins')).toHaveClass(/is-ready/);
      expect(await place()).toBe(0);
      await page.waitForTimeout(800); // a glide to the panel, if any
      await expect(page.locator('.ins-build:visible')).toHaveCount(1);
      await expect(build.locator('.ins-cover')).toBeInViewport({ ratio: 0.5 });
      await expect(last).toHaveAttribute('aria-current', 'true');
    });
  });
}

test('focus on a stand-in control moves to the real one when the script comes', async ({ page }) => {
  for (const [from, to] of [['.fallback-email', '.cta-more'], ['.ins-pick >> nth=2', '.ins-pick >> nth=2']]) {
    const release = await hold(page, SCRIPT);
    await page.goto('/projects/', { waitUntil: 'commit' });
    await page.locator(from).focus();
    release();
    await expect(page.locator('.ins')).toHaveClass(/is-ready/);
    await expect(page.locator(to)).toBeFocused();
    await expect(page.locator(to)).toHaveJSProperty('tagName', 'BUTTON');
    await page.unroute(SCRIPT);
  }
});

test.describe('a script that comes late leaves a visitor where they are', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('the row of projects keeps the tile with focus, or the ones browsed to, on screen', async ({ page }) => {
    for (const how of ['focus', 'scroll']) {
      const release = await hold(page, SCRIPT);
      await page.goto('/', { waitUntil: 'commit' });
      const tile = page.locator('.rail > li:not([data-rail-copy])').nth(5);
      await tile.waitFor();
      if (how === 'focus') await tile.locator('a').focus();
      else await tile.evaluate((li) => { li.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' }); const rail = /** @type {HTMLElement} */ (li.parentElement); rail.scrollTo({ left: rail.scrollLeft + li.getBoundingClientRect().left - 40, behavior: 'instant' }); });
      await expect(tile, `${how}: before the script`).toBeInViewport({ ratio: 0.9 });
      release();
      await expect(page.locator('.works')).toHaveClass(/is-ready/);
      await painted(page); await painted(page);
      await expect(tile, `${how}: after it`).toBeInViewport({ ratio: 0.9 });
      if (how === 'focus') await expect(tile.locator('a')).toBeFocused();
      await page.unroute(SCRIPT);
    }
  });

  test('a visitor who has moved on from a linked project is not pulled back to it', async ({ page }) => {
    for (const late of [false, true]) {
      const release = await hold(page, SCRIPT);
      await page.goto('/projects/#fundsicles', { waitUntil: 'commit' });
      await expect(page.locator('.ins-build#fundsicles')).toBeInViewport();
      expect(await page.locator('.ins-build:visible').evaluateAll((all) => all.map((el) => el.id)), 'the linked project, before the script').toEqual(['fundsicles']);
      const reading = page.locator('.closer .h2');
      // With the wheel, as a visitor: until then the browser itself holds the page at the link.
      await expect.poll(async () => { await page.mouse.wheel(0, 600); return reading.evaluate((el) => { const r = el.getBoundingClientRect(); return r.top > 0 && r.bottom < innerHeight; }); }, { intervals: [250] }).toBe(true);
      // Either the script comes now, or first the 3 s limit passes and every build is stacked.
      if (late) await expect(page.locator('html')).not.toHaveClass(/js-wait/);
      else { release(); await expect(page.locator('.ins')).toHaveClass(/is-ready/); }
      await page.waitForTimeout(700); // a glide back, if any
      await expect(reading, late ? 'after 3 s without it' : 'after the script').toBeInViewport();
      release();
      await page.unroute(SCRIPT);
    }
  });

  test('a tier with keyboard focus stays open', async ({ page }) => {
    const release = await hold(page, SCRIPT);
    await page.goto('/services/', { waitUntil: 'commit' });
    const tier = page.locator('.svc-tier').nth(1), quote = tier.locator('a.btn');
    await quote.waitFor();
    await page.keyboard.press('Tab');
    await quote.focus();
    release();
    await expect(tier.locator('.rv-tog')).toHaveAttribute('aria-expanded', 'true');
    await expect.poll(() => tier.locator('.dia').evaluate((el) => el.getBoundingClientRect().height > 20 && getComputedStyle(el).opacity === '1')).toBe(true);
    await expect(quote).toBeFocused();
    await page.locator('.isl').hover();
    await quote.evaluate((el) => /** @type {HTMLElement} */ (el).blur());
    await expect(tier.locator('.rv-tog'), 'and folds when focus leaves').toHaveAttribute('aria-expanded', 'false');
  });
});

for (const [what, file] of [['sky', '**/_astro/sky.*.js'], ['lens', '**/_astro/lens.*.js']]) {
  test(`without the ${what} the controls still work`, async ({ page }) => {
    /** @type {string[]} */
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    let refused = 0;
    await page.route(file, (route) => { refused++; return route.abort(); });
    await page.goto('/projects/');
    await page.locator('.ins-pick').filter({ hasText: 'Fundsicles' }).click();
    await expect(page.locator('.ins-build#fundsicles')).toBeVisible();
    await page.getByRole('button', { name: 'check me out' }).press('Enter');
    await expect(page.locator('#contact-menu')).toBeVisible();
    await expect.poll(() => refused, `the ${what} was asked for`).toBeGreaterThan(0);
    await page.waitForTimeout(500);
    expect(errors, 'uncaught errors').toEqual([]);
  });
}

for (const [what, remove] of /** @type {[string, () => void][]} */ ([
  ['IntersectionObserver', () => { Reflect.deleteProperty(window, 'IntersectionObserver'); }],
  ['the clipboard', () => { Object.defineProperty(navigator, 'clipboard', { value: undefined }); }],
  ['browser storage', () => { for (const name of ['sessionStorage', 'localStorage']) Object.defineProperty(window, name, { get() { throw new DOMException('denied', 'SecurityError'); } }); }],
])) {
  test(`a browser without ${what} gets a working site`, async ({ page }) => {
    /** @type {string[]} */
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.addInitScript(remove);
    for (const route of ['/', '/projects/']) {
      await page.goto(route);
      await page.getByRole('button', { name: 'check me out' }).press('Enter');
      await expect(page.locator('#contact-menu').getByRole('link', { name: 'Email me' })).toBeVisible();
      if (what === 'the clipboard') await expect(page.locator('[data-copy]')).toHaveCount(0);
    }
    await page.locator('.ins-pick').last().click();
    await expect(page.locator('.ins-build').last()).toBeVisible();
    expect(errors).toEqual([]);
  });
}
