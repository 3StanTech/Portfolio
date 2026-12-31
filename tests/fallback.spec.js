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
    /** @type {string[]} */
    const asked = [];
    page.on('request', (request) => { if (request.resourceType() === 'image') asked.push(new URL(request.url()).pathname); });
    await page.goto('/projects/', { waitUntil: 'networkidle' });
    expect(await page.locator('.ins-build img:visible').count()).toBe(await page.locator('.ins-build').count());
    const project = await page.locator('.ins-build img:visible').evaluateAll((all) => all.map((img) => new URL(/** @type {HTMLImageElement} */ (img).currentSrc).pathname));
    const rest = await page.locator('img:visible').evaluateAll((all) => all.map((img) => new URL(/** @type {HTMLImageElement} */ (img).currentSrc).pathname));
    expect(asked).toEqual(expect.arrayContaining(project));
    // By picture, not by file: a browser may take another size of one it shows.
    const picture = (/** @type {string} */ file) => file.split('.')[0], shown = rest.map(picture);
    expect(asked.filter((file) => file.startsWith('/_astro/') && !shown.includes(picture(file))), 'pictures fetched but not shown').toEqual([]);
  });
});

test('between 961 and 1079 pixels the sheet has its final height before the script comes', { tag: '@chromium' }, async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 1400 });
  const release = await hold(page, SCRIPT);
  await page.goto('/projects/', { waitUntil: 'commit' });
  const height = () => page.locator('.ins-panel').evaluate((el) => Math.round(el.getBoundingClientRect().height));
  await page.locator('.ins-body:visible').waitFor();
  await page.evaluate(() => document.fonts.ready);
  await painted(page);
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
    for (const [how, width, which] of /** @type {[string, number, number][]} */ ([['focus', 1280, 5], ['focus', 768, 1], ['focus', 1000, 1], ['scroll', 1280, 5]])) {
      await page.setViewportSize({ width, height: 800 });
      const release = await hold(page, SCRIPT);
      await page.goto('/', { waitUntil: 'commit' });
      const tile = page.locator('.rail > li:not([data-rail-copy])').nth(which);
      await tile.waitFor();
      if (how === 'focus') await tile.locator('a').focus();
      else await tile.evaluate((li) => { li.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' }); const rail = /** @type {HTMLElement} */ (li.parentElement); rail.scrollTo({ left: rail.scrollLeft + li.getBoundingClientRect().left - 40, behavior: 'instant' }); });
      await expect(tile, `${how} at ${width}px: before the script`).toBeInViewport({ ratio: 0.9 });
      release();
      await expect(page.locator('.works')).toHaveClass(/is-ready/);
      await painted(page); await painted(page);
      await expect(tile, `${how} at ${width}px: after it`).toBeInViewport({ ratio: 0.9 });
      if (how === 'focus') await expect(tile.locator('a')).toBeFocused();
      await page.unroute(SCRIPT);
    }
  });

  /** Where an element is on the screen. @param {import('@playwright/test').Locator} el */
  const top = (el) => el.evaluate((node) => Math.round(node.getBoundingClientRect().top));
  for (const [where, size] of /** @type {const} */ ([['a phone', { width: 390, height: 844 }], ['a desktop', { width: 1280, height: 800 }]])) {
    for (const late of [false, true]) {
      test(`a visitor who reads on from a linked project keeps their place, on ${where}${late ? ', 3 s without the script' : ''}`, async ({ page, browserName }) => {
        await page.setViewportSize(size);
        const release = await hold(page, SCRIPT);
        // The 3 s limit passes when the test says so, not when a busy machine is slow.
        await page.addInitScript(() => { const later = window.setTimeout; window.setTimeout = /** @type {any} */ ((/** @type {any} */ run, /** @type {number} */ ms) => { if (ms === 3000) { Object.assign(window, { giveUp: run }); return 0; } return later(run, ms); }); });
        await page.goto('/projects/#fundsicles', { waitUntil: 'commit' });
        const build = page.locator('.ins-build#fundsicles');
        await expect(build).toBeVisible();
        const wait = page.locator('html.js-wait');
        await expect(wait, 'the script is still on its way').toHaveCount(1);
        expect(await page.locator('.ins-build:visible').evaluateAll((all) => all.map((el) => el.id)), 'the linked project, before the script').toEqual(['fundsicles']);
        // Down to the end of the project's sheet, part of the project still on screen.
        await expect.poll(async () => { if (browserName === 'webkit') await page.evaluate(() => scrollBy({ top: 120, behavior: 'instant' })); /* its wheel can turn seconds later */ else await page.mouse.wheel(0, 120); return build.evaluate((el) => el.getBoundingClientRect().bottom < innerHeight * 0.7); }, { intervals: [100] }).toBe(true);
        // Until the last turn of the wheel has been drawn.
        await page.evaluate(() => new Promise((done) => { let last = -1, since = 0; const timer = setInterval(() => { if (scrollY !== last) { last = scrollY; since = performance.now(); } else if (performance.now() - since > 400) { clearInterval(timer); done(undefined); } }, 50); }));
        const actions = build.locator('.ins-actions'), before = await top(actions), start = await top(build);
        if (late) {
          await page.evaluate(() => /** @type {any} */ (window).giveUp());
          await expect(wait).toHaveCount(0);
          expect(Math.abs(await top(build) - start), 'pixels it moved after 3 s').toBeLessThanOrEqual(2);
        }
        release();
        await expect(page.locator('.ins')).toHaveClass(/is-ready/);
        await page.waitForLoadState('load');
        await page.waitForTimeout(700); // a glide back, if any
        await expect(page.locator('.is-current')).toHaveAttribute('id', 'fundsicles');
        await expect(page.locator('.ins-tour'), 'a linked project keeps the tour paused').toHaveAttribute('aria-pressed', 'false');
        if (!late) expect(Math.abs(await top(actions) - before), 'pixels it moved').toBeLessThanOrEqual(40);
        await expect(build).toBeInViewport();
        // The address still names the project, so a reload or Back finds it.
        await expect(page).toHaveURL(/#fundsicles$/);
        await page.unroute(SCRIPT);
      });
    }
  }

  test('3 s without the script do not move a visitor reading the list of projects', async ({ page, browserName }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const release = await hold(page, SCRIPT);
    await page.goto('/projects/#fundsicles', { waitUntil: 'commit' });
    await page.locator('.ins-build#fundsicles').waitFor();
    const row = page.locator('.ins-pick').nth(1);
    await expect.poll(async () => { if (browserName === 'webkit') await page.evaluate(() => scrollBy({ top: 60, behavior: 'instant' })); else await page.mouse.wheel(0, 60); return page.evaluate(() => scrollY); }).toBeGreaterThan(50);
    await page.waitForTimeout(400);
    const before = await top(row);
    await expect(page.locator('html.js-wait')).toHaveCount(0);
    expect(await top(row), 'after 3 s').toBe(before);
    release();
    await expect(page.locator('.ins')).toHaveClass(/is-ready/);
    await page.waitForLoadState('load');
    await page.waitForTimeout(700);
    expect(Math.abs(await top(row) - before), 'and when the script comes').toBeLessThanOrEqual(2);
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
      expect(errors, `uncaught errors on ${route} without ${what}`).toEqual([]);
      await page.getByRole('button', { name: 'check me out' }).press('Enter');
      await expect(page.locator('#contact-menu').getByRole('link', { name: 'Email me' })).toBeVisible();
      if (what === 'the clipboard') await expect(page.locator('[data-copy]')).toHaveCount(0);
    }
    await page.locator('.ins-pick').last().click();
    await expect(page.locator('.ins-build').last()).toBeVisible();
    expect(errors).toEqual([]);
  });
}
