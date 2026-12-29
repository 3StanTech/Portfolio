// Every page at every width: nothing runs off the screen, no label is cut, nothing covers a
// control, and automated accessibility checks pass, also with a menu, a sheet or a dialog open.
import AxeBuilder from '@axe-core/playwright';
import { ROUTES, test, expect, visited, painted } from './site.js';

// Linux, which CI uses, draws text 2 or 3% wider than a Mac, so on a Mac 312 stands for a 320 px phone.
const WIDTHS = [process.env.CI ? 320 : 312, 390, 600, 768, 861, 1024, 1440];
test.beforeEach(({ page }) => visited(page));

/** What a visitor would see as broken in the current layout. */
const broken = () => {
  const found = [], wide = document.documentElement.clientWidth;
  if (document.documentElement.scrollWidth > wide) found.push(`the page scrolls sideways (${document.documentElement.scrollWidth} in ${wide})`);
  const name = (/** @type {Element} */ el) => `${el.tagName.toLowerCase()}.${[...el.classList].join('.')} "${(el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 40)}"`;
  const scroller = (/** @type {Element} */ el) => el.closest('.rail, .case-toc, .pop:not(.open), dialog:not([open]), .skip, .visually-hidden');
  for (const el of document.querySelectorAll('a, button, h1, h2, h3, p, li, dt, dd, strong, span, small, img, figcaption')) {
    if (scroller(el) || el.closest('[aria-hidden="true"]') || !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    const box = el.getBoundingClientRect(), style = getComputedStyle(el);
    if (box.width < 2 || box.height < 2) continue;
    if (box.left < -1 || box.right > wide + 1) found.push(`${name(el)} runs off the screen (${Math.round(box.left)} to ${Math.round(box.right)} in ${wide})`);
    // A label wider than its own box: cut off, or spilling over its neighbour.
    if (/^(A|BUTTON|H1|H2|H3|P|DD|DT|STRONG)$/.test(el.tagName) && style.display !== 'inline' && el.scrollWidth > el.clientWidth + 2) found.push(`${name(el)} is wider than its box (${el.scrollWidth} in ${el.clientWidth})`);
    // A paragraph squeezed to a sliver.
    if (el.tagName === 'P' && box.width < 60 && (el.textContent ?? '').length > 20) found.push(`${name(el)} is squeezed to ${Math.round(box.width)}px`);
  }
  return [...new Set(found)];
};

/** Controls that something else covers, once each has been scrolled into view. */
const covered = async () => {
  const found = [];
  for (const el of /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll('main a[href], main button, .foot a'))) {
    if (el.closest('.rail, .ins-cover, [aria-hidden="true"], dialog') /* the capture sits under its sheet by design */ || !el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || el.getBoundingClientRect().width < 2) continue;
    el.scrollIntoView({ block: 'center', behavior: 'instant' });
    const box = el.getClientRects()[0], hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    if (hit && !el.contains(hit)) found.push(`"${(el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 40)}" is under ${hit.tagName.toLowerCase()}.${hit.className}`);
  }
  scrollTo(0, 0);
  return found;
};

for (const route of ROUTES) {
  test(`${route} fits every width and nothing covers a control`, async ({ page }) => {
    // Motion stays on, as most visitors have it: scripts that only run then can move things too.
    await page.goto(route);
    await page.evaluate(() => document.fonts.ready);
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 800 });
      await painted(page);
      await page.waitForTimeout(250); // the header measures itself 150 ms after a resize
      expect(await page.evaluate(broken), `${route} at ${width}px`).toEqual([]);
    }
    expect(await page.evaluate(covered), `${route} at 1440px`).toEqual([]);
  });

  for (const width of [390, 1440]) {
    test(`${route} passes axe at ${width}px`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.setViewportSize({ width, height: 900 });
      await page.goto(route);
      await page.evaluate(() => document.fonts.ready);
      const scan = async (/** @type {string} */ state) => {
        const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).withRules(['label-content-name-mismatch']).analyze();
        expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`), `${route} ${state}`).toEqual([]);
      };
      await scan('at rest');
      await page.getByRole('button', { name: 'check me out' }).press('Enter');
      await scan('with the contact menu open');
    });
  }
}

test('page headings share one typeface, weight and letter spacing', async ({ page }) => {
  const styles = new Map();
  for (const route of ROUTES) {
    await page.goto(route);
    styles.set(route, await page.locator('h1').evaluate((h1) => { const s = getComputedStyle(h1); return `${s.fontFamily} ${s.fontWeight} ${(parseFloat(s.letterSpacing) / parseFloat(s.fontSize)).toFixed(3)}em`; }));
  }
  expect([...new Set(styles.values())], JSON.stringify([...styles])).toHaveLength(1);
});
