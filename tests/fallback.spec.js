// What a visitor gets when part of the site does not arrive or a browser feature is missing.
// The console-error rule in site.js is off here: some of these failures are the point.
import { test, expect } from '@playwright/test';
import { ROUTES } from './site.js';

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
  for (const route of ['/projects/#fundsicles', '/services/', '/']) {
    await page.goto(route);
    await expect.poll(() => page.evaluate(() => document.getAnimations().filter((a) => a instanceof CSSAnimation && a.animationName === 'bh-failsafe' && a.playState !== 'finished').length), { message: 'the entry cover lifts by itself', timeout: 8000 }).toBe(0);
    await expect(page.locator('html'), 'the page stops waiting for its script').not.toHaveClass(/js-wait/, { timeout: 8000 });
    expect(await page.evaluate(state), route).toMatchObject({ hidden: [], dead: [], contact: true });
  }
  await page.goto('/projects/#fundsicles');
  await expect(page.locator('.ins-build#fundsicles')).toBeInViewport();
});

for (const [what, file] of [['sky', '**/_astro/sky.*.js'], ['lens', '**/_astro/lens.*.js']]) {
  test(`without the ${what} the controls still work`, async ({ page }) => {
    /** @type {string[]} */
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.route(file, (route) => route.abort());
    await page.goto('/projects/');
    await page.locator('.ins-pick').nth(2).click();
    await expect(page.locator('.ins-build.is-current')).toHaveAttribute('id', 'fundsicles');
    await page.getByRole('button', { name: 'check me out' }).press('Enter');
    await expect(page.locator('#contact-menu')).toBeVisible();
    await page.waitForTimeout(1000);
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
      await expect(page.locator('.contact')).toHaveClass(/is-ready/);
      await page.getByRole('button', { name: 'check me out' }).press('Enter');
      await expect(page.locator('#contact-menu').getByRole('link', { name: 'Email me' })).toBeVisible();
      if (what === 'the clipboard') await expect(page.locator('[data-copy]')).toHaveCount(0);
    }
    await expect(page.locator('.ins')).toHaveClass(/is-ready/);
    expect(errors).toEqual([]);
  });
}
