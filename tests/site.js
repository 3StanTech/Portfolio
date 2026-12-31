// Shared by the browser tests: the routes, the screen sizes and a page opened ready to test.
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test as base, expect } from '@playwright/test';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
/** Every page in the build, so a new page is tested without being listed anywhere. */
export const ROUTES = readdirSync(dist, { recursive: true, encoding: 'utf8' }).filter((file) => file.endsWith('.html')).map((file) => `/${file.replaceAll('\\', '/').replace(/index\.html$/, '')}`).sort();
/** The case studies among them. */
export const CASES = ROUTES.filter((route) => /^\/projects\/[^/]+\/$/.test(route));
/** The text of a built page, for what a test compares the browser with. */
export const built = (/** @type {string} */ route) => readFileSync(`${dist}${route.endsWith('/') ? `${route}index.html` : route}`, 'utf8');
export const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
/** @typedef {import('@playwright/test').Page} Page */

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
export const visited = (/** @type {Page} */ page) => page.addInitScript(() => { try { sessionStorage.setItem('bh-visited', '1'); } catch { /* storage may be blocked on purpose */ } });

/** Two frames: a new size, media query or class is only certain to show after the browser has drawn. */
export const painted = (/** @type {Page} */ page) => page.evaluate(() => new Promise((done) => { requestAnimationFrame(() => requestAnimationFrame(done)); }));

/** The two ways a visitor asks for stillness, each switched on (or off) while the page is open.
 *  Save-Data exists in Chromium only and no tool can switch it, so the page gets a stand-in. */
export const CALM = /** @type {[string, (page: Page) => Promise<void>, (page: Page, on: boolean) => Promise<void>][]} */ ([
  ['reduced motion', async () => {}, (page, on) => page.emulateMedia({ reducedMotion: on ? 'reduce' : 'no-preference' })],
  ['Save-Data', async (page) => {
    await page.addInitScript(() => {
      const kept = () => { try { return sessionStorage.getItem('metered') === '1'; } catch { return false; } };
      const line = Object.assign(new EventTarget(), { saveData: kept() });
      Object.defineProperty(navigator, 'connection', { value: line });
      Object.assign(window, { meter: (/** @type {boolean} */ on) => { line.saveData = on; sessionStorage.setItem('metered', on ? '1' : '0'); line.dispatchEvent(new Event('change')); } });
    });
  }, (page, on) => page.evaluate((value) => /** @type {any} */ (window).meter(value), on)],
]);

/** Holds back every file that matches until release() is called, so a test acts before it arrives
 *  however slow the machine is. @param {Page} page @param {string} files */
export const hold = async (page, files) => {
  /** @type {() => void} */
  let release = () => {};
  const gate = new Promise((done) => { release = () => done(undefined); });
  await page.route(files, async (route) => { await gate; await route.continue(); });
  return () => release();
};
/** The page's one script (Base.astro). */
export const SCRIPT = '**/_astro/Base*.js';

/** Track requests from navigation, including cancelled and unfinished image downloads.
 *  @param {Page} page */
export function imageRequests(page) {
  const requested = new Set();
  page.on('request', (req) => { if (req.resourceType() === 'image') requested.add(req.url()); });
  return (/** @type {import('@playwright/test').Locator} */ images) => images.evaluateAll((els) =>
    /** @type {HTMLImageElement[]} */ (els).flatMap((img) => [
      img.src, ...img.srcset.split(',').filter(Boolean).map((entry) => new URL(entry.trim().split(/\s+/)[0], document.baseURI).href),
    ])).then((urls) => urls.filter((url) => requested.has(url)));
}
