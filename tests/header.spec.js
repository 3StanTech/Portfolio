// The island header and the contact menu, by touch, mouse and keyboard.
import { contact } from '../src/data/contact.ts';
import { PHONE, test, expect, visited, painted } from './site.js';

const island = '.isl', menu = '#contact-menu';
test.beforeEach(({ page }) => visited(page));
const mode = (/** @type {import('@playwright/test').Page} */ page) => page.locator(island).getAttribute('data-mode');

test.describe('by touch', () => {
  test.use(PHONE);
  test('the first tap opens the island and only the second follows a link', async ({ page }) => {
    await page.goto('/services/');
    for (const scroll of [0, 600]) {
      await page.evaluate((y) => scrollTo({ top: y, behavior: 'instant' }), scroll);
      await expect(page.locator(island)).toHaveAttribute('data-mode', scroll ? 'mini' : 'compact');
      await page.locator(island).tap();
      await expect(page.locator(island)).toHaveAttribute('data-mode', 'expanded');
      expect(page.url()).toContain('/services/');
      await page.touchscreen.tap(195, 500); // a tap elsewhere closes it
      await expect(page.locator(island)).not.toHaveAttribute('data-mode', 'expanded');
    }
    await page.locator(island).tap();
    await page.waitForTimeout(700);
    await page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: 'About' }).tap();
    await page.waitForURL('**/about/');
  });

  test('a click reported as a mouse after a touch still counts as that touch (iOS)', async ({ page }) => {
    await page.goto('/');
    await page.locator(island).evaluate((el) => {
      const at = { bubbles: true, cancelable: true, isPrimary: true, clientX: 150, clientY: 30 }, target = /** @type {Element} */ (el.querySelector('.brand'));
      target.dispatchEvent(new PointerEvent('pointerdown', { ...at, pointerId: 7, pointerType: 'touch' }));
      target.dispatchEvent(new PointerEvent('pointerup', { ...at, pointerId: 7, pointerType: 'touch' }));
      target.dispatchEvent(new PointerEvent('click', { ...at, pointerId: 1, pointerType: 'mouse', detail: 1 }));
    });
    await expect(page.locator(island)).toHaveAttribute('data-mode', 'expanded');
    // A scripted or assistive click has no press behind it, so it follows the link at once.
    await page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: 'Services' }).evaluate((el) => /** @type {HTMLElement} */ (el).click());
    await expect(page, 'a scripted click on an open island').toHaveURL(/\/services\/$/);
    // Also while the island is closed, and although it was touched before.
    await expect(page.locator(island)).toHaveAttribute('data-mode', 'compact');
    await page.locator(island).dispatchEvent('pointerdown', { pointerId: 9, pointerType: 'touch', isPrimary: true, bubbles: true });
    await page.getByRole('link', { name: 'About' }).first().evaluate((el) => /** @type {HTMLElement} */ (el).click());
    await expect(page, 'a scripted click on a closed island').toHaveURL(/\/about\/$/);
  });
});

for (const width of [320, 360, 390, 600, 861, 1440]) {
  test(`the open island and the menu fit at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 700 });
    await page.goto('/services/');
    await page.evaluate(() => document.fonts.ready);
    // WebKit can compress the logo link before measuring the width of a face.
    await expect(page.locator('.face-expanded .brand'), 'logo link flex-shrink').toHaveCSS('flex-shrink', '0');
    for (const y of [0, 700]) {
      await page.evaluate((top) => scrollTo({ top, behavior: 'instant' }), y);
      await painted(page);
      await page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: 'Tristan Dolfo, home' }).focus();
      await expect.poll(() => mode(page)).toBe('expanded');
      const fit = () => page.locator('.face-expanded').evaluate((face) => {
        const outer = /** @type {Element} */ (face.closest('.isl')).getBoundingClientRect(), row = /** @type {Element} */ (face.closest('.isl-wrap')).getBoundingClientRect();
        const inner = [...face.querySelectorAll('a')].map((a) => a.getBoundingClientRect()).filter((r) => r.width);
        const logo = /** @type {Element} */ (face.querySelector('.logo')).getBoundingClientRect();
        return { links: inner.every((r) => r.left >= outer.left - 1 && r.right <= outer.right + 1), row: row.left >= 0 && row.right <= innerWidth, logo: Math.round(logo.width) };
      });
      await expect.poll(fit, { message: `the open island, scrolled ${y}`, timeout: 8000 }).toEqual({ links: true, row: true, logo: 32 });
      await page.locator(':focus').evaluate((el) => /** @type {HTMLElement} */ (el).blur());

      await page.getByRole('button', { name: 'check me out' }).press('Enter');
      await expect(page.locator(menu)).toBeVisible();
      await expect.poll(async () => { const box = await page.locator(menu).boundingBox(); return box && box.x >= 11 && box.x + box.width <= width - 11; }, { message: `the menu keeps its margins, scrolled ${y}` }).toBe(true);
      await page.keyboard.press('Escape');
    }
  });
}

test('the island re-measures itself when the window changes size', async ({ page }) => {
  await page.goto('/');
  for (const width of [390, 1280, 700]) {
    await page.setViewportSize({ width, height: 800 });
    await painted(page);
    await page.waitForTimeout(1100);
    const gap = await page.locator('.face-compact').evaluate((face) => /** @type {Element} */ (face.closest('.isl')).getBoundingClientRect().right - /** @type {Element} */ (face.querySelector('.status')).getBoundingClientRect().right);
    expect(gap, `room after the status text at ${width}px`).toBeGreaterThan(8);
    expect(gap, `room after the status text at ${width}px`).toBeLessThan(60);
  }
});

test('the menu opens from the keyboard, closes with Escape and gives focus back', async ({ page, browserName }) => {
  await page.goto('/');
  const trigger = page.getByRole('button', { name: 'check me out' });
  await trigger.press('Enter');
  await expect(page.locator(menu).getByRole('link', { name: 'Email me' })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(page.locator(menu).getByRole('button', { name: 'Copy email address' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  // Closed is closed at once: nothing in it can take focus while it animates shut.
  await trigger.press('Enter');
  await page.keyboard.press('Escape');
  // macOS WebKit uses Option-Tab to include links in keyboard navigation.
  await page.keyboard.press(browserName === 'webkit' && process.platform === 'darwin' ? 'Alt+Tab' : 'Tab');
  expect(await page.locator(menu).evaluate((el) => el.contains(document.activeElement)), 'focus went into the closed menu').toBe(false);
  await expect(page.locator('main a[href^="mailto:"]').first()).toBeFocused();
});

test('under reduced motion the menu is complete the moment it opens', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const hidden = await page.evaluate(() => {
    /** @type {HTMLElement} */ (document.querySelector('.cta-more')).click();
    return [...document.querySelectorAll('#contact-menu *')].filter((el) => getComputedStyle(el).visibility !== 'visible' || Number(getComputedStyle(el).opacity) < 0.5).length;
  });
  expect(hidden).toBe(0);
});

test('leaving with the mouse never hides the link that has keyboard focus', async ({ page }) => {
  await page.goto('/services/');
  await page.locator(island).hover();
  await page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: 'Projects' }).focus();
  await page.mouse.move(700, 600);
  await page.waitForTimeout(500);
  expect(await mode(page)).toBe('expanded');
});

test('the island holds still under a resting pointer', async ({ page }) => {
  await page.setViewportSize({ width: 600, height: 800 });
  await page.goto('/services/');
  await page.evaluate(() => scrollTo({ top: 700, behavior: 'instant' }));
  await expect.poll(() => mode(page)).toBe('mini');
  await page.waitForTimeout(900); // until it has shrunk
  // Every change of face in the next second and a half: it should open once, and stay open.
  const faces = page.locator(island).evaluate((el) => new Promise((done) => {
    const seen = [el.getAttribute('data-mode')], look = () => { const now = el.getAttribute('data-mode'); if (now !== seen.at(-1)) seen.push(now); };
    const timer = setInterval(look, 8); setTimeout(() => { clearInterval(timer); done(seen); }, 1500);
  }));
  const box = await page.locator(island).boundingBox();
  if (box) await page.mouse.move(box.x + 3, box.y + box.height / 2);
  expect(await faces).toEqual(['mini', 'expanded']);
});

test('copying the address says so, then puts the label back', async ({ page, context, browserName }) => {
  test.skip(browserName === 'webkit', 'WebKit grants the clipboard only to a real gesture');
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');
  await page.getByRole('button', { name: 'check me out' }).press('Enter');
  const copy = page.locator('[data-copy]');
  await copy.click();
  await expect(copy).toContainText('Copied');
  await expect(page.locator('[data-copy-status]')).toContainText('Email address copied');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(contact.email);
  await expect(copy).toContainText('Copy email address');
  await page.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new Error('blocked')); });
  await copy.click();
  await expect(copy).toContainText('Copy blocked');
  await expect(page.locator('[data-copy-status]')).toContainText('The address is');
});

test('Escape cancels pending hover and keyboard activation enters a hovered menu', async ({ page }) => {
  await page.goto('/');
  const trigger = page.locator('.cta-more');
  // Leave no time between the pointer crossing the trigger and dismissal.
  await trigger.evaluate((button) => {
    button.parentElement?.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }));
    /** @type {HTMLElement} */ (button).click();
    button.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  });
  await page.waitForTimeout(200);
  expect(await trigger.getAttribute('aria-expanded'), 'Escape overrides hover').toBe('false');
  await trigger.hover();
  await expect(trigger).toHaveAttribute('aria-expanded', 'true');
  await trigger.press('Enter');
  await expect(page.locator(menu).getByRole('link', { name: 'Email me' })).toBeFocused();
});

test('even a small label behind the island darkens its glass', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/services/');
  await page.evaluate(() => document.fonts.ready);
  const bar = page.locator(island);
  const density = () => bar.evaluate((el) => Number(getComputedStyle(el).getPropertyValue('--density')));
  await expect.poll(density).toBe(0);
  // Put one existing line of text just inside the left edge, between sample points.
  const box = await bar.boundingBox();
  if (!box) throw new Error('No island');
  await page.locator('main .kicker').evaluate((el, r) => {
    el.textContent = 'I';
    el.style.cssText = `position: fixed; left: ${r.x + 6}px; top: ${r.y + 14}px; display: block; width: 10px; font: 12px/1 sans-serif`;
    window.dispatchEvent(new Event('scroll'));
  }, box);
  await expect.poll(density, { message: 'small text behind the island needs smoked glass' }).toBe(1);
});

test('a second pen tap dismisses the contact menu', async ({ page }) => {
  await page.goto('/');
  const trigger = page.locator('.cta-more');
  for (const open of ['true', 'false']) {
    await trigger.dispatchEvent('pointerdown', { pointerType: 'pen', isPrimary: true });
    await trigger.dispatchEvent('pointerup', { pointerType: 'pen', isPrimary: true });
    await trigger.dispatchEvent('click', { detail: 1 });
    expect(await trigger.getAttribute('aria-expanded'), 'pen tap toggles the menu').toBe(open);
  }
});
