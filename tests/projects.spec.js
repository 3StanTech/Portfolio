// The Projects Inspector, its details dialogs and the case-study section menu.
import { readFileSync, readdirSync } from 'node:fs';
import { CASES, PHONE, built, imageRequests, test, expect, visited, painted } from './site.js';

test.beforeEach(({ page }) => visited(page));
const entries = new URL('../src/content/projects/', import.meta.url);
/** How many projects have a blurb. */
const written = readdirSync(entries).filter((file) => /^blurb: *\S/m.test(readFileSync(new URL(file, entries), 'utf8'))).length;
/** @typedef {import('@playwright/test').Page} Page */
const shown = (/** @type {Page} */ page) => page.locator('.ins-build.is-current').getAttribute('id');
/** A click with the mouse, without moving the pointer there (hovering a row selects it too). */
const press = (/** @type {import('@playwright/test').Locator} */ target) => target.dispatchEvent('click', { detail: 1 });
const touring = (/** @type {Page} */ page) => page.locator('.ins-tour').getAttribute('aria-pressed');

test('a link to a build opens it, stops the tour, and works again when followed again', async ({ page }) => {
  await page.goto('/projects/#fundsicles');
  expect(await shown(page)).toBe('fundsicles');
  expect(await touring(page)).toBe('false');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.evaluate(() => { location.hash = '#herminias'; });
  await expect.poll(() => shown(page)).toBe('herminias');
  // The same link once more, after looking at another build and scrolling away.
  await page.evaluate(() => document.querySelector('.closer .inner')?.insertAdjacentHTML('beforeend', '<a href="/projects/#herminias">Again</a>'));
  await page.locator('.ins-pick:not([aria-current=true])').first().hover();
  await expect.poll(() => shown(page)).not.toBe('herminias');
  expect(await page.evaluate(() => location.hash)).toBe('#herminias');
  await page.getByRole('link', { name: 'Again' }).click();
  await expect.poll(() => shown(page)).toBe('herminias');
  await expect(page.locator('.ins-build#herminias .ins-cover')).toBeInViewport({ ratio: 0.5 });
  await page.goto('/projects/#no-such-build');
  await page.reload();
  expect(await shown(page)).toBe(await page.locator('.ins-build').first().getAttribute('id'));
});

test('a project whose address starts with a digit or holds a dot works like any other', async ({ page }) => {
  await page.route('**/projects/', (route) => route.fulfill({ contentType: 'text/html', body: built('/projects/').replaceAll(/(?<=["#-])fundsicles(?=["-])/g, '2027.demo') }));
  await page.goto('/projects/#2027.demo');
  await expect.poll(() => shown(page)).toBe('2027.demo');
  await page.getByRole('tab', { name: 'Outcome' }).click();
  await expect(page.getByRole('tabpanel', { name: 'Outcome' })).toBeVisible();
  await page.locator('.is-current .details').click();
  await expect(page.locator('dialog[open]')).toBeVisible();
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
  await page.locator('.ins-pick').nth(5).hover({ position: { x: 60, y: 20 } });
  await page.waitForTimeout(800);
  await expect(cover).toBeFocused();
});

test('a row that slides under a resting pointer does not take the preview', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/projects/');
  const row = await page.locator('.ins-pick').nth(3).boundingBox().then((b) => /** @type {NonNullable<typeof b>} */ (b));
  await page.mouse.move(row.x + 40, row.y + row.height / 2 - 300); // above the list
  const before = await shown(page);
  await page.evaluate(() => scrollBy({ top: 300, behavior: 'instant' }));
  await page.waitForTimeout(500);
  expect(await shown(page)).toBe(before);
  await page.mouse.move(row.x + 44, row.y + row.height / 2 - 300);
  await expect.poll(() => shown(page), 'a pointer that moves does').not.toBe(before);
});

test('the phone capture is never hidden behind the details', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const width of [390, 1000, 1080, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/projects/');
    // Every build and both tabs, clicked and measured in the page itself: 64 cases in four loads.
    const { covered, tried } = await page.evaluate(async () => {
      const click = (/** @type {Element | null} */ el) => el?.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 })), found = [];
      let cases = 0;
      for (const row of document.querySelectorAll('.ins-pick')) {
        click(row);
        const build = /** @type {Element} */ (document.querySelector('.ins-build.is-current'));
        click(build.querySelector('.ins-cover'));
        for (const tab of build.querySelectorAll('[role=tab]')) {
          click(tab);
          const picture = /** @type {HTMLImageElement} */ (build.querySelector('.phone'));
          await picture.decode();
          if (!picture.checkVisibility({ opacityProperty: true }) || Number(getComputedStyle(picture).opacity) < 1 || !picture.naturalWidth) found.push(`${row.textContent?.trim()}: no phone capture shows`);
          if (tab.getAttribute('aria-selected') !== 'true') found.push(`${row.textContent?.trim()}: ${tab.textContent} did not open`);
          cases++;
          const phone = picture.getBoundingClientRect(), sheet = /** @type {Element} */ (build.querySelector('.ins-body')).getBoundingClientRect();
          if (sheet.top < phone.bottom) found.push(`${row.textContent?.trim()}, ${tab.textContent}: covers ${Math.round(phone.bottom - sheet.top)}px`);
        }
      }
      return { covered: found, tried: cases };
    });
    expect(covered, `at ${width}px`).toEqual([]);
    expect(tried).toBe(2 * await page.locator('.ins-pick').count());
    expect(tried).toBeGreaterThan(0);
  }
});

test('the details sheet lies on the desktop capture, or flush below it on narrow screens', { tag: '@chromium' }, async ({ page }) => {
  // With motion on, as most visitors have it, and across a resize.
  for (const [from, to] of [[390, 390], [1000, 1280], [1280, 1000], [1440, 1440]]) {
    await page.setViewportSize({ width: from, height: 900 });
    await page.goto('/projects/#fundsicles');
    await page.locator('.is-current .ins-body').hover(); // its light is on, as for a visitor pointing at it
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

test.describe('the tour', { tag: '@chromium' }, () => {
  test.use({ viewport: { width: 1280, height: 900 } });
  test('moves on by itself, and holds while a details dialog is open', async ({ page }) => {
    await page.goto('/projects/');
    await page.locator('.ins').evaluate((el) => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
    const first = await shown(page);
    await expect.poll(() => shown(page), { timeout: 8000 }).not.toBe(first);
    expect(await page.evaluate(() => location.hash)).toBe('');
    await page.locator('.ins-tour').press('Enter'); await page.locator('.ins-tour').press('Enter');
    expect(await touring(page)).toBe('true');
    const now = await shown(page);
    await page.evaluate((id) => /** @type {HTMLDialogElement} */ (document.getElementById(`pm-${id}`)).showModal(), now);
    await page.waitForTimeout(5600);
    expect(await shown(page)).toBe(now);
  });

  test('pauses for every manual pick', async ({ page }) => {
    const picks = { 'the next arrow': '.ins-next', 'a tab': '.is-current [role=tab][aria-selected=false]', 'the capture': '.is-current .flip-hint', 'a row': '.ins-pick >> nth=-1', 'project details': '.is-current .details' };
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
    await page.locator('.ins-pick').last().tap();
    await expect.poll(() => page.locator('.ins-panel').evaluate((el) => Math.abs(Math.round(el.getBoundingClientRect().top) - 96))).toBeLessThan(3);
  });

  test('controls are big enough to tap', async ({ page }) => {
    await page.goto('/projects/');
    const small = await page.locator('.is-current .ins-actions :is(a, button), .ins-pick, .is-current [role=tab]').evaluateAll((all) => all.filter((el) => { const r = el.getBoundingClientRect(); return r.width && r.height < (el.matches('[role=tab]') ? 34 : 44); }).map((el) => `${el.textContent} ${Math.round(el.getBoundingClientRect().height)}px`));
    expect(small).toEqual([]);
    await page.goto(CASES[0]);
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
    // iOS reports the click after a touch as a mouse with another id. It still closes from outside only.
    const tap = (/** @type {number} */ x, /** @type {number} */ y) => dialog.evaluate((el, [clientX, clientY]) => {
      const at = { bubbles: true, cancelable: true, isPrimary: true, clientX, clientY };
      for (const type of ['pointerdown', 'pointerup']) el.dispatchEvent(new PointerEvent(type, { ...at, pointerId: 7, pointerType: 'touch' }));
      el.dispatchEvent(new PointerEvent('click', { ...at, pointerId: 1, pointerType: 'mouse', detail: 1 }));
    }, [x, y]);
    await trigger.click();
    await tap(640, 350);
    await expect(dialog).toBeVisible();
    await tap(20, 20);
    await expect(dialog).toHaveCount(0);
  });

  test('the picture that moves has a pause, and none where nothing moves', { tag: '@chromium' }, async ({ page }) => {
    await page.goto('/projects/#bubu-workout');
    await page.locator('.is-current .details').click();
    const dialog = page.locator('dialog.pm[open]'), shows = () => dialog.locator('.pm-media img').evaluate((img) => /** @type {HTMLImageElement} */ (img).currentSrc);
    const moving = await shows();
    await dialog.getByRole('button', { name: 'Pause the animation' }).click();
    await expect.poll(shows).toContain('still');
    await dialog.getByRole('button', { name: 'Play the animation' }).click();
    await expect.poll(shows).toBe(moving);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect.poll(shows).toContain('still');
    await expect(dialog.getByRole('button', { name: /the animation/ })).toHaveCount(0);
    await page.keyboard.press('Escape');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto('/projects/#fundsicles');
    await page.locator('.is-current .details').click();
    await expect(dialog.getByRole('button', { name: /the animation/ })).toHaveCount(0);
  });

  test('stays open when a drag starts inside or a scripted click lands on it', async ({ page }) => {
    await page.goto('/projects/');
    await page.locator('.is-current .details').click();
    // From the title, as when selecting its text; a drag from the picture would start a file drag.
    const title = await page.locator('dialog.pm[open] h2').boundingBox().then((b) => /** @type {NonNullable<typeof b>} */ (b));
    await page.mouse.move(title.x + 20, title.y + title.height / 2); await page.mouse.down(); await page.mouse.move(10, 10, { steps: 4 }); await page.mouse.up();
    await expect(page.locator('dialog.pm[open]'), 'a cross-edge drag leaves the dialog open').toBeVisible();
    await page.locator('dialog.pm[open]').evaluate((el) => /** @type {HTMLElement} */ (el).click());
    await expect(page.locator('dialog.pm[open]')).toBeVisible();
  });

  test('scrolls from the keyboard, keeps its actions in view and shows the whole story', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    let scrolled = 0, blurbs = 0;
    for (const [width, height] of [[1280, 500], [390, 700], [320, 568]]) {
      await page.setViewportSize({ width, height });
      await page.goto('/projects/');
      const rows = page.locator('.ins-pick');
      for (let i = 0; i < await rows.count(); i++) {
        await press(rows.nth(i));
        const id = await shown(page), dialog = page.locator('dialog.pm[open]'), body = dialog.locator('.pm-body'), where = `${id} at ${width} x ${height}`;
        await page.locator('.is-current .details').press('Enter');
        await expect(dialog).toHaveAttribute('id', `pm-${id}`);
        // Tab from the close button lands on the text; End takes it to its last line.
        await dialog.getByRole('button', { name: 'Close' }).focus();
        await page.keyboard.press('Tab');
        await expect(body, where).toBeFocused();
        await expect(body, 'Safari puts only a marked scroller in the Tab order').toHaveJSProperty('tabIndex', 0);
        const room = await body.evaluate((el) => el.scrollHeight - el.clientHeight);
        if (room > 4) { await page.keyboard.press('End'); await expect.poll(() => body.evaluate((el) => Math.round(el.scrollTop)), where).toBeGreaterThan(room - 3); scrolled++; }
        const blurb = await page.locator('.is-current .ins-overview .blurb').evaluateAll((all) => all[0]?.textContent ?? '');
        if (blurb) blurbs++;
        const found = await dialog.evaluate(async (el, blurb) => {
          const text = /** @type {HTMLElement} */ (el.querySelector('.pm-body')), frame = text.getBoundingClientRect(), last = /** @type {Element} */ (text.lastElementChild).getBoundingClientRect(), shell = el.getBoundingClientRect();
          const wide = [...el.querySelectorAll('p, a, h2, strong')].filter((n) => n.scrollWidth > n.clientWidth + 2 && getComputedStyle(n).display !== 'inline').map((n) => n.textContent);
          const thin = [...el.querySelectorAll('p')].filter((p) => p.getBoundingClientRect().width < 120 && (p.textContent ?? '').length > 25).map((p) => p.textContent);
          // On a wide dialog the text uses the width, and a cover picture is never cropped.
          const room = text.clientWidth - 2 * parseFloat(getComputedStyle(text).paddingLeft), narrow = innerWidth > 700 ? [...text.querySelectorAll('p:not(.pm-meta)')].filter((p) => p.getBoundingClientRect().width < room * 0.8).map((p) => p.textContent) : [];
          const img = /** @type {HTMLImageElement} */ (el.querySelector('.pm-media img')); await img.decode();
          const shape = img.getBoundingClientRect(), cropped = getComputedStyle(img).objectFit === 'cover' && Math.abs(shape.width / shape.height / (img.naturalWidth / img.naturalHeight) - 1) > 0.02;
          const actions = [...el.querySelectorAll('.pm-actions > *')].map((n) => n.getBoundingClientRect());
          return { narrow, cropped, end: last.bottom <= frame.bottom + 1, actions: actions.length > 0 && actions.every((r) => r.top >= frame.bottom - 1 && r.bottom <= shell.bottom + 1), onScreen: shell.top >= 0 && shell.bottom <= innerHeight, story: (text.textContent ?? '').includes(blurb), wide, thin };
        }, blurb);
        expect(found, where).toEqual({ narrow: [], cropped: false, end: true, actions: true, onScreen: true, story: true, wide: [], thin: [] });
        await page.keyboard.press('Escape');
        await expect(dialog).toHaveCount(0);
      }
    }
    expect(scrolled, 'dialogs with more text than fits').toBeGreaterThan(0);
    expect(blurbs, 'dialogs with a blurb to compare, at three sizes').toBe(3 * written);
  });
});

for (const route of CASES) {
  test(`${route}: the section menu marks the section it jumped to`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    for (const [width, height] of [[1440, 900], [390, 844]]) {
      await page.setViewportSize({ width, height });
      await page.goto(route);
      await page.evaluate(() => document.fonts.ready);
      const links = await page.locator('[data-case-toc] a').all();
      expect(links.length).toBeGreaterThan(2);
      for (const link of links) {
        await link.click();
        await painted(page); await painted(page);
        const at = await page.evaluate(() => ({ top: Math.round(/** @type {Element} */ (document.querySelector(location.hash)).getBoundingClientRect().top), end: scrollY + innerHeight >= document.documentElement.scrollHeight - 2 }));
        if (!at.end) expect(at.top).toBe(96);
        await expect(link).toHaveAttribute('aria-current', 'location');
      }
    }
  });
}

test('short screens leave room to read project details and reach every action', async ({ page }) => {
  await page.goto('/projects/');
  for (const [width, height] of [[568, 320], [320, 480], [812, 375]]) {
    await page.setViewportSize({ width, height });
    for (const row of await page.locator('.ins-pick').all()) {
      await press(row);
      await page.locator('.is-current .details').press('Enter');
      const dialog = page.locator('dialog.pm[open]');
      await dialog.locator('img').evaluate((img) => /** @type {HTMLImageElement} */ (img).decode());
      const room = await dialog.evaluate((el) => {
        const body = /** @type {HTMLElement} */ (el.querySelector('.pm-body')), style = getComputedStyle(body);
        const height = body.clientHeight - parseFloat(style.paddingBlockStart) - parseFloat(style.paddingBlockEnd);
        const end = /** @type {Element} */ (el.querySelector('.pm-actions')).getBoundingClientRect().bottom;
        const img = /** @type {Element} */ (el.querySelector('img'));
        return { fits: img.clientHeight <= (img.closest('.pm-media')?.clientHeight ?? 0), readable: height >= 2 * parseFloat(style.lineHeight) - 1, actions: end <= el.getBoundingClientRect().bottom + 1 };
      });
      expect(room, `${width}×${height} ${await shown(page)}`).toEqual({ fits: true, readable: true, actions: true });
      await page.keyboard.press('Escape');
    }
  }
});

test('a direct project link only downloads that build’s previews', async ({ page }) => {
  const requests = imageRequests(page);
  await page.goto('/projects/#fundsicles');
  await page.locator('.is-current .desk').evaluate((img) => /** @type {HTMLImageElement} */ (img).decode());
  expect(await requests(page.locator('.is-current .desk'))).not.toHaveLength(0);
  const downloaded = await requests(page.locator('.ins-build:not(.is-current) img'));
  expect(downloaded, 'unused captures on a deep link').toEqual([]);
});

test('encoded project links select the same build and a malformed escape leaves it usable', async ({ page }) => {
  await page.goto('/projects/#%66undsicles');
  expect(await shown(page)).toBe('fundsicles');
  expect(await touring(page)).toBe('false');
  await page.evaluate(() => { location.hash = '#%'; });
  await painted(page);
  expect(await shown(page)).toBe('fundsicles');
  await page.evaluate(() => { location.hash = '#herminia%73'; });
  await expect.poll(() => shown(page)).toBe('herminias');
});

test('a pending hover cannot undo an arrow-key selection', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1400 });
  await page.goto('/projects/');
  const rows = page.locator('.ins-pick');
  await rows.first().focus();
  // Both inputs occur in one task, before the delayed hover can fire.
  await rows.first().evaluate((row) => {
    const rect = row.getBoundingClientRect();
    row.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse', clientX: rect.left + 30, clientY: rect.top + 20 }));
    row.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'ArrowDown' }));
  });
  await expect(rows.nth(1)).toBeFocused();
  await page.waitForTimeout(300);
  expect(await rows.nth(1).getAttribute('aria-current'), 'keyboard selection survives pending hover').toBe('true');
});

test('explicit picks replace the project address and survive reload', async ({ page }) => {
  await page.goto('/projects/?from=work#fundsicles');
  const length = await page.evaluate(() => history.length);
  const bubu = page.locator('.ins-pick').filter({ hasText: 'Bubu' });
  await bubu.click();
  expect(await shown(page)).toBe('bubu-workout');
  await expect(page).toHaveURL('/projects/?from=work#bubu-workout');
  await page.reload();
  expect(await shown(page)).toBe('bubu-workout');
  await bubu.press('ArrowUp');
  await expect(page).toHaveURL(`/projects/?from=work#${await shown(page)}`);
  await page.locator('.ins-next').click();
  await expect(page).toHaveURL('/projects/?from=work#bubu-workout');
  expect(await page.evaluate(() => history.length)).toBe(length);
});

test('holding an arrow updates the address on first press and release', async ({ page }) => {
  await page.goto('/projects/?from=work');
  await page.locator('.ins-pick').first().focus();
  await page.keyboard.down('ArrowDown');
  const first = await shown(page);
  expect(await page.evaluate(() => location.hash)).toBe(`#${first}`);
  await page.keyboard.down('ArrowDown');
  await page.keyboard.down('ArrowDown');
  const last = await shown(page);
  expect(last).not.toBe(first);
  expect(await page.evaluate(() => location.hash)).toBe(`#${first}`);
  await page.keyboard.up('ArrowDown');
  await expect(page).toHaveURL(`/projects/?from=work#${last}`);
  await page.reload();
  expect(await shown(page)).toBe(last);
});
