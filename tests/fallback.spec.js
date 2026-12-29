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

test('blocked script files leave a page that works', async ({ page }) => {
  await page.route('**/_astro/*.js', (route) => route.abort());
  // The brightest pixel of the headline, as drawn: under the black cover there is none.
  const lit = async () => { const { channels } = await sharp(await page.locator('h1').screenshot()).stats(); return Math.max(...channels.slice(0, 3).map((c) => c.max)); };
  for (const route of ['/projects/#fundsicles', '/services/', '/']) {
    await page.goto(route);
    await expect.poll(lit, { message: 'the entry cover lifts by itself', timeout: 8000 }).toBeGreaterThan(200);
    await expect.poll(() => page.evaluate(state), { message: route, timeout: 8000 }).toMatchObject({ hidden: [], dead: [], contact: true });
  }
  await page.goto('/projects/#fundsicles');
  await expect(page.locator('.ins-build#fundsicles')).toBeInViewport({ timeout: 8000 });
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
