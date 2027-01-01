// The panels that fold their text (Home's process rail, the Services tiers): what is shown, what
// the "+" announces and what stays in the accessibility tree always agree, and nothing jumps.
import { PHONE, test, expect, visited, painted } from './site.js';

test.beforeEach(({ page }) => visited(page));
/** @typedef {import('@playwright/test').Page} Page */
const panels = (/** @type {Page} */ page) => page.locator('.rv').evaluateAll((all) => all.map((el) => {
  const body = /** @type {Element} */ (el.querySelector('.dia, li > p'));
  return { open: body.getBoundingClientRect().height > 20 && Number(getComputedStyle(body).opacity) > 0.9, said: el.querySelector('.rv-tog')?.getAttribute('aria-expanded') === 'true' };
}));
const top = (/** @type {Page} */ page) => page.locator('.closer').evaluate((el) => Math.round(el.getBoundingClientRect().top + scrollY));
/** Waits until no panel is still opening or folding. */
const settle = async (/** @type {Page} */ page) => {
  await page.waitForTimeout(100);
  await painted(page);
  await expect.poll(() => page.locator('.rv').evaluateAll((all) => all.flatMap((el) => el.getAnimations({ subtree: true })).filter((a) => a instanceof CSSTransition).length)).toBe(0);
};

for (const route of ['/', '/services/']) {
  test(`${route} opens one panel at a time and moves nothing below it`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(route);
    await page.evaluate(() => document.fonts.ready);
    await settle(page);
    const count = await page.locator('.rv').count(), start = await top(page), heights = () => page.locator('.rv').evaluateAll((all) => all.map((el) => Math.round(el.getBoundingClientRect().height)));
    const folded = await heights();
    for (let i = 0; i < count; i++) {
      await page.locator('.rv').nth(i).hover();
      await settle(page);
      const now = await panels(page), tall = await heights();
      expect(now.map((p) => p.open), `hovering panel ${i + 1}`).toEqual(now.map((_, k) => k === i));
      expect(now.every((p) => p.open === p.said)).toBe(true);
      expect(tall.filter((h, k) => k !== i), 'the others keep their folded height').toEqual(folded.filter((_, k) => k !== i));
      expect(await top(page)).toBe(start);
    }
    await page.mouse.move(2, 2);
    await settle(page);
    expect((await panels(page)).some((p) => p.open || p.said)).toBe(false);
    // Folded text is clipped, never removed: the accessibility tree still holds every word of it.
    for (const panel of await page.locator('.rv').all()) {
      const read = (await panel.ariaSnapshot()).replace(/["\s]+/g, ' '), texts = await panel.locator('.dia li, .dia p, li > p').allTextContents();
      expect(texts.length).toBeGreaterThan(0);
      for (const text of texts) expect(read).toContain(text.replace(/["\s]+/g, ' ').trim());
    }
  });

  test(`${route} opens a panel for keyboard focus and folds it after`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(route);
    await settle(page);
    const control = page.locator('.rv').first().locator(route === '/' ? '.rv-tog' : 'a');
    await page.keyboard.press('Tab');
    await control.focus();
    await settle(page);
    expect((await panels(page))[0]).toEqual({ open: true, said: true });
    await page.keyboard.press('Shift+Tab');
    await settle(page);
    expect((await panels(page))[0]).toEqual({ open: false, said: false });
  });
}

test.describe('by touch', () => {
  test.use(PHONE);
  for (const route of ['/', '/services/']) {
    test(`${route} opens and folds with a tap on "+" and reserves no gap`, async ({ page }) => {
      await page.goto(route);
      await settle(page);
      const start = await top(page), plus = page.locator('.rv-tog').first();
      const under = await page.locator('.rv').evaluateAll((all) => all.flatMap((el) => {
        const button = /** @type {Element} */ (el.querySelector('.rv-tog')).getBoundingClientRect(), x = button.left + button.width / 2 - 8, y = button.top + button.height / 2 - 8;
        return [...el.querySelectorAll('h2, h3, .svc-tag, .badge')].filter((label) => { const text = document.createRange(); text.selectNodeContents(label); const r = label.matches('.badge') ? label.getBoundingClientRect() : text.getBoundingClientRect(); return r.right > x && r.left < x + 16 && r.bottom > y && r.top < y + 16; }).map((label) => label.textContent);
      }));
      expect(under, 'labels the "+" is drawn over').toEqual([]);
      // From each folded panel to the next, or to the end of their group: the usual spacing, no held space.
      const gaps = await page.locator('.rv').evaluateAll((all) => all.map((el) => {
        const group = /** @type {Element} */ (el.parentElement), next = el.nextElementSibling?.getBoundingClientRect(), box = group.getBoundingClientRect(), end = box.bottom - parseFloat(getComputedStyle(group).paddingBottom);
        return Math.round((next?.height ? next.top : end) - el.getBoundingClientRect().bottom);
      }));
      expect(Math.max(...gaps), `space below the folded panels: ${gaps.join(', ')}`).toBeLessThanOrEqual(24);
      await plus.tap(); await settle(page);
      expect((await panels(page))[0]).toEqual({ open: true, said: true });
      expect(await top(page)).toBeGreaterThan(start);
      await plus.tap(); await settle(page);
      expect((await panels(page))[0]).toEqual({ open: false, said: false });
      expect(await top(page)).toBe(start);
    });
  }
});

test('Tab keeps the quote in view after each tier opens', { tag: '@chromium' }, async ({ page }) => {
  for (const [width, height, reduce] of [[1440, 850, 0], [667, 320, 0], [1440, 850, 1]]) {
    await page.emulateMedia({ reducedMotion: reduce ? 'reduce' : 'no-preference' });
    await page.setViewportSize({ width, height });
    await page.goto('/services/');
    await page.evaluate(() => document.fonts.ready);
    const quotes = page.locator('.svc-tier a');
    for (let i = 0; i < 30 && !await quotes.first().evaluate((a) => a === document.activeElement); i++) await page.keyboard.press('Tab');
    for (const [i, quote] of (await quotes.all()).entries()) {
      if (i) await page.keyboard.press('Tab');
      await expect(quote).toBeFocused();
      await settle(page);
      const room = await quote.evaluate((el) => {
        const box = el.getBoundingClientRect();
        return Math.min(box.top - parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop), innerHeight - box.bottom);
      });
      expect(room, `tier ${i + 1} at ${width}px`).toBeGreaterThanOrEqual(5);
    }
  }
});

for (const javaScriptEnabled of [true, false]) {
  test.describe(javaScriptEnabled ? 'folding' : 'without JavaScript', () => {
    test.use({ javaScriptEnabled });
    for (const width of [320, 1440]) test(`large text fits the open service tiers at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('/services/');
      await expect.poll(() => page.evaluate(() => document.fonts.status)).toBe('loaded');
      // Change only the font size after the initial layout. No viewport resize to help.
      if (javaScriptEnabled) await painted(page);
      await page.evaluate(() => { document.documentElement.style.fontSize = '24px'; });
      if (javaScriptEnabled) await painted(page);
      const start = await top(page);
      for (const tier of await page.locator('.svc-tier').all()) {
        if (javaScriptEnabled) { await tier.locator('h2').hover(); await settle(page); }
        expect(await tier.locator('.dia').evaluate((el) => el.scrollHeight - el.clientHeight)).toBe(0);
        expect(await top(page)).toBe(start);
      }
    });
  });
}
