// Shared by the browser tests: the routes, the screen sizes and a page opened ready to test.
import { test as base, expect } from '@playwright/test';

export const ROUTES = ['/', '/projects/', '/services/', '/about/', '/projects/omni-reviewer/', '/projects/cafe-dashboard/', '/projects/fundsicles/', '/404.html'];
export const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };

/** Every test fails on an uncaught error or a console error, whatever it was checking. */
export const test = base.extend({
  page: async ({ page }, use) => {
    /** @type {string[]} */
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
    await use(page);
    expect(errors, 'errors in the browser console').toEqual([]);
  },
});
export { expect };

/** Skips the first-visit entry animation, for tests that are not about it. */
export const visited = (/** @type {import('@playwright/test').Page} */ page) => page.addInitScript(() => { try { sessionStorage.setItem('bh-visited', '1'); } catch { /* storage may be blocked on purpose */ } });

/** Two frames: a new size, media query or class is only certain to show after the browser has drawn. */
export const painted = (/** @type {import('@playwright/test').Page} */ page) => page.evaluate(() => new Promise((done) => { requestAnimationFrame(() => requestAnimationFrame(done)); }));
