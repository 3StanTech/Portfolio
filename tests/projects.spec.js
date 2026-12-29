// The Projects Inspector, its details dialogs and the case-study section menu.
import { PHONE, test, expect, visited, painted } from './site.js';

test.beforeEach(({ page }) => visited(page));
/** @typedef {import('@playwright/test').Page} Page */
const shown = (/** @type {Page} */ page) => page.locator('.ins-build.is-current').getAttribute('id');
/** A click with the mouse, without moving the pointer there (hovering a row selects it too). */
const press = (/** @type {import('@playwright/test').Locator} */ target) => target.dispatchEvent('click', { detail: 1 });
const touring = (/** @type {Page} */ page) => page.locator('.ins-tour').getAttribute('aria-pressed');

test('a link to a build opens it, stops the tour, and works again when followed again', async ({ page }) => {
  await page.goto('/projects/#fundsicles');
  expect(await shown(page)).toBe('fundsicles');
  expect(await touring(page)).toBe('false');
  await page.evaluate(() => { location.hash = '#herminias'; });
  await expect.poll(() => shown(page)).toBe('herminias');
  await page.goto('/projects/#no-such-build');
  await page.reload();
  expect(await shown(page)).toBe(await page.locator('.ins-build').first().getAttribute('id'));
});

test('the arrow keys keep focus on a row that is in view, and Enter moves to the preview', async ({ page }) => {
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 667 });
    await page.goto('/projects/');
    const rows = page.locator('.ins-pick');
    await rows.first().focus();
    for (let i = 1; i < await rows.count(); i++) {
      await page.keyboard.press('ArrowDown');
      await expect(rows.nth(i)).toBeFocused();
      await expect(rows.nth(i)).toBeInViewport({ ratio: 0.9 });
    }
    await page.keyboard.press('Enter');
    await expect(page.locator('.is-current .ins-cover')).toBeFocused();
  }
});

test('hovering a row shows its build, but never takes the preview away from keyboard focus', { tag: '@chromium' }, async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/projects/');
  await page.locator('.ins-pick').nth(3).hover();
  await expect.poll(() => shown(page)).toBe(await page.locator('.ins-build').nth(3).getAttribute('id'));
  expect(await touring(page), 'hovering holds the tour, it does not pause it').toBe('true');
  // The row under the pointer is already on show; asking for it with the keyboard must still move focus.
  await page.locator('.ins-pick').nth(2).focus();
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('.ins-pick').nth(3)).toBeFocused();
  const cover = page.locator('.is-current .ins-cover');
  await cover.focus();
  await page.locator('.ins-pick').nth(5).hover();
  await page.waitForTimeout(400);
  await expect(cover).toBeFocused();
});

test('the phone capture is never hidden behind the details', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const width of [390, 1000, 1080, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/projects/');
    // Every build and both tabs, clicked and measured in the page itself: 64 cases in four loads.
    const covered = await page.evaluate(() => {
      const click = (/** @type {Element | null} */ el) => el?.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 })), found = [];
      for (const row of document.querySelectorAll('.ins-pick')) {
        click(row);
        const build = /** @type {Element} */ (document.querySelector('.ins-build.is-current'));
        click(build.querySelector('.ins-cover'));
        for (const tab of build.querySelectorAll('[role=tab]')) {
          click(tab);
          const phone = /** @type {Element} */ (build.querySelector('.phone')).getBoundingClientRect(), sheet = /** @type {Element} */ (build.querySelector('.ins-body')).getBoundingClientRect();
          if (sheet.top < phone.bottom) found.push(`${row.textContent?.trim()}, ${tab.textContent}: covers ${Math.round(phone.bottom - sheet.top)}px`);
        }
      }
      return found;
    });
    expect(covered, `at ${width}px`).toEqual([]);
  }
});

test('the details sheet lies on the desktop capture, or flush below it on narrow screens', { tag: '@chromium' }, async ({ page }) => {
  // With motion on, as most visitors have it, and across a resize.
  for (const [from, to] of [[390, 390], [1000, 1280], [1280, 1000], [1440, 1440]]) {
    await page.setViewportSize({ width: from, height: 900 });
    await page.goto('/projects/#fundsicles');
    await expect(page.locator('.is-current .fx-spot')).toBeAttached();
    await page.setViewportSize({ width: to, height: 900 });
    await painted(page); await painted(page);
    const at = await page.locator('.is-current').evaluate((el) => {
      const cover = /** @type {Element} */ (el.querySelector('.ins-cover')).getBoundingClientRect(), sheet = /** @type {Element} */ (el.querySelector('.ins-body')).getBoundingClientRect();
      return { left: Math.round(sheet.left - cover.left), right: Math.round(cover.right - sheet.right), below: Math.round(sheet.top - cover.bottom), foot: Math.round(cover.bottom - sheet.bottom) };
    });
    if (to >= 1080) expect(at, `${from} to ${to}px`).toMatchObject({ left: 18, foot: 18 });
    else expect(at, `${from} to ${to}px`).toMatchObject({ left: 0, right: 0, below: 12 });
  }
});

test('between 961 and 1079 pixels the page keeps its height while builds change', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1000, height: 900 });
  await page.goto('/projects/');
  await page.evaluate(() => document.fonts.ready);
  await painted(page); await painted(page);
  const heights = new Set();
  for (const row of await page.locator('.ins-pick').all()) {
    await press(row);
    for (const tab of await page.locator('.is-current [role=tab]').all()) {
      await press(tab); await painted(page);
      heights.add(await page.locator('.ins-panel').evaluate((el) => Math.round(el.getBoundingClientRect().height)));
    }
  }
  expect([...heights]).toHaveLength(1);
});

test('the sheet stays readable over its capture', { tag: '@chromium' }, async ({ page }) => {
  // Text colour against the brightest backdrop the sheet's own tint lets through (a white capture).
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/projects/');
  for (const row of await page.locator('.ins-pick').all()) {
    await press(row);
    await page.waitForTimeout(300);
    const thin = await page.locator('.is-current .ins-body').evaluate((el) => { const s = getComputedStyle(el); return { density: Number(s.getPropertyValue('--density')), dim: /brightness\(0\.7\)/.test(s.backdropFilter), blur: /blur\(16px\)/.test(s.backdropFilter) }; });
    expect(thin.density, `${await row.textContent()}: the tint follows the capture behind it`).toBeGreaterThan(0);
    expect(thin).toMatchObject({ dim: true, blur: true });
  }
});

test.describe('the tour', { tag: '@chromium' }, () => {
  test.use({ viewport: { width: 1280, height: 900 } });
  test('moves on by itself, and holds while a details dialog is open', async ({ page }) => {
    await page.goto('/projects/');
    await page.locator('.ins').evaluate((el) => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
    const first = await shown(page);
    await expect.poll(() => shown(page), { timeout: 8000 }).not.toBe(first);
    await page.locator('.ins-tour').press('Enter'); await page.locator('.ins-tour').press('Enter');
    expect(await touring(page)).toBe('true');
    const now = await shown(page);
    await page.evaluate((id) => /** @type {HTMLDialogElement} */ (document.getElementById(`pm-${id}`)).showModal(), now);
    await page.waitForTimeout(5600);
    expect(await shown(page)).toBe(now);
  });

  test('pauses for every manual pick', async ({ page }) => {
    const picks = { 'the next arrow': '.ins-next', 'a tab': '.is-current [role=tab][aria-selected=false]', 'the capture': '.is-current .flip-hint', 'a row': '.ins-pick >> nth=4', 'project details': '.is-current .details' };
    for (const [what, target] of Object.entries(picks)) {
      await page.goto('/projects/');
      expect(await touring(page)).toBe('true');
      await page.locator(target).click();
      expect(await touring(page), what).toBe('false');
    }
  });
});

test.describe('on a phone', () => {
  test.use(PHONE);
  test('tapping Play starts the tour although the button keeps focus', { tag: '@chromium' }, async ({ page }) => {
    await page.goto('/projects/#fundsicles');
    await page.waitForTimeout(600);
    await page.locator('.ins-tour').tap();
    expect(await touring(page)).toBe('true');
    await expect.poll(() => shown(page), { timeout: 8000 }).not.toBe('fundsicles');
  });

  test('picking a build lands its panel just below the header', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/projects/');
    await page.locator('.ins-pick').nth(4).tap();
    await expect.poll(() => page.locator('.ins-panel').evaluate((el) => Math.abs(Math.round(el.getBoundingClientRect().top) - 96))).toBeLessThan(3);
  });

  test('controls are big enough to tap', async ({ page }) => {
    await page.goto('/projects/');
    const small = await page.locator('.is-current .ins-actions :is(a, button), .ins-pick, .is-current [role=tab]').evaluateAll((all) => all.filter((el) => { const r = el.getBoundingClientRect(); return r.width && r.height < (el.matches('[role=tab]') ? 34 : 44); }).map((el) => `${el.textContent} ${Math.round(el.getBoundingClientRect().height)}px`));
    expect(small).toEqual([]);
    await page.goto('/projects/fundsicles/');
    expect(await page.locator('.crumbs a').evaluate((el) => el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
  });
});

test.describe('project details', () => {
  test.use({ viewport: { width: 1280, height: 700 } });
  test('closes with Escape, its button or a click outside, and gives focus back', async ({ page }) => {
    await page.goto('/projects/');
    const trigger = page.locator('.is-current .details'), dialog = page.locator('dialog.pm[open]');
    for (const close of [() => page.keyboard.press('Escape'), () => dialog.getByRole('button', { name: 'Close' }).click(), () => page.mouse.click(20, 20)]) {
      await trigger.click();
      await expect(dialog).toBeVisible();
      await close();
      await expect(dialog).toHaveCount(0);
      await expect(trigger).toBeFocused();
    }
  });

  test('stays open when a drag starts inside or a scripted click lands on it', async ({ page }) => {
    await page.goto('/projects/');
    await page.locator('.is-current .details').click();
    // From the title, as when selecting its text; a drag from the picture would start a file drag.
    const title = await page.locator('dialog.pm[open] h2').boundingBox().then((b) => /** @type {NonNullable<typeof b>} */ (b));
    await page.mouse.move(title.x + 20, title.y + title.height / 2); await page.mouse.down(); await page.mouse.move(10, 10, { steps: 4 }); await page.mouse.up();
    await page.locator('dialog.pm[open]').evaluate((el) => /** @type {HTMLElement} */ (el).click());
    await expect(page.locator('dialog.pm[open]')).toBeVisible();
  });

  test('scrolls from the keyboard, keeps its actions in view and shows the whole story', async ({ page }) => {
    for (const [width, height] of [[1280, 500], [390, 700], [320, 568]]) {
      await page.setViewportSize({ width, height });
      await page.goto('/projects/');
      for (const id of await page.locator('dialog.pm').evaluateAll((all) => all.map((el) => el.id))) {
        const dialog = page.locator(`#${id}`);
        await dialog.evaluate((el) => /** @type {HTMLDialogElement} */ (el).showModal());
        const found = await dialog.evaluate((el) => {
          const body = /** @type {HTMLElement} */ (el.querySelector('.pm-body')), actions = /** @type {Element} */ (el.querySelector('.pm-actions')), shell = el.getBoundingClientRect();
          const wide = [...el.querySelectorAll('p, a, h2, strong')].filter((n) => n.scrollWidth > n.clientWidth + 2 && getComputedStyle(n).display !== 'inline').map((n) => n.textContent);
          const thin = [...el.querySelectorAll('p')].filter((p) => p.getBoundingClientRect().width < 120 && (p.textContent ?? '').length > 25).map((p) => p.textContent);
          // On a wide dialog the text uses the width, and a cover picture is never cropped.
          const room = body.clientWidth - 2 * parseFloat(getComputedStyle(body).paddingLeft), narrow = innerWidth > 700 ? [...body.querySelectorAll('p:not(.pm-meta)')].filter((p) => p.getBoundingClientRect().width < room * 0.8).map((p) => p.textContent) : [];
          const img = /** @type {HTMLImageElement} */ (el.querySelector('.pm-media img')), shape = img.getBoundingClientRect(), natural = Number(img.getAttribute('width')) / Number(img.getAttribute('height'));
          const cropped = getComputedStyle(img).objectFit === 'cover' && Math.abs(shape.width / shape.height / natural - 1) > 0.02;
          return { narrow, cropped, reachable: body.tabIndex === 0 && Boolean(body.getAttribute('aria-label')), actions: actions.getBoundingClientRect().bottom <= shell.bottom + 1, onScreen: shell.top >= 0 && shell.bottom <= innerHeight, blurb: Boolean(el.querySelector('.pm-blurb')?.textContent), wide, thin };
        });
        expect(found, `${id} at ${width} x ${height}`).toEqual({ narrow: [], cropped: false, reachable: true, actions: true, onScreen: true, blurb: true, wide: [], thin: [] });
        await dialog.evaluate((el) => /** @type {HTMLDialogElement} */ (el).close());
      }
    }
  });
});

for (const slug of ['omni-reviewer', 'cafe-dashboard', 'fundsicles']) {
  test(`${slug}: the section menu marks the section it jumped to`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    for (const [width, height] of [[1440, 900], [390, 844]]) {
      await page.setViewportSize({ width, height });
      await page.goto(`/projects/${slug}/`);
      await page.evaluate(() => document.fonts.ready);
      for (const link of await page.locator('[data-case-toc] a').all()) {
        await link.click();
        await painted(page); await painted(page);
        const at = await page.evaluate(() => ({ top: Math.round(/** @type {Element} */ (document.querySelector(location.hash)).getBoundingClientRect().top), end: scrollY + innerHeight >= document.documentElement.scrollHeight - 2 }));
        if (!at.end) expect(at.top).toBe(96);
        await expect(link).toHaveAttribute('aria-current', 'location');
      }
    }
  });
}
