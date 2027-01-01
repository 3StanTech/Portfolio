// Every page at every width: nothing runs off the screen, no label is cut, nothing covers a
// control, text can be read against what is really behind it, and automated accessibility checks
// pass, also with the menu, a folded panel or a dialog open.
import AxeBuilder from '@axe-core/playwright';
import sharp from 'sharp';
import { CASES, ROUTES, test, expect, visited, painted } from './site.js';
/** @typedef {import('@playwright/test').Page} Page */

// Linux, which CI uses, draws text 2 or 3% wider than a Mac, so on a Mac 312 stands for a 320 px phone.
const WIDTHS = [process.env.CI ? 320 : 312, 390, 600, 768, 861, 1024, 1440];
test.beforeEach(({ page }) => visited(page));

/** What a visitor would see as broken in the current layout. */
const broken = () => {
  const found = [], wide = document.documentElement.clientWidth;
  if (document.documentElement.scrollWidth > wide) found.push(`the page scrolls sideways (${document.documentElement.scrollWidth} in ${wide})`);
  const name = (/** @type {Element} */ el) => `${el.tagName.toLowerCase()}.${[...el.classList].join('.')} "${(el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 40)}"`;
  const scroller = (/** @type {Element} */ el) => el.closest('.rail, .case-toc, .pop:not(.open), dialog:not([open]), .skip, .visually-hidden');
  let seen = 0;
  for (const el of document.querySelectorAll('a, button, h1, h2, h3, p, li, dt, dd, strong, span, small, img, figcaption')) {
    if (scroller(el) || el.closest('[aria-hidden="true"]') || !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    const box = el.getBoundingClientRect(), style = getComputedStyle(el);
    if (box.width < 2 || box.height < 2) continue;
    seen++;
    if (box.left < -1 || box.right > wide + 1) found.push(`${name(el)} runs off the screen (${Math.round(box.left)} to ${Math.round(box.right)} in ${wide})`);
    // A label wider than its own box: cut off, or spilling over its neighbour.
    if (/^(A|BUTTON|H1|H2|H3|P|DD|DT|STRONG)$/.test(el.tagName) && style.display !== 'inline' && el.scrollWidth > el.clientWidth + 2) found.push(`${name(el)} is wider than its box (${el.scrollWidth} in ${el.clientWidth})`);
    // A paragraph squeezed to a sliver.
    if (el.tagName === 'P' && box.width < 60 && (el.textContent ?? '').length > 20) found.push(`${name(el)} is squeezed to ${Math.round(box.width)}px`);
  }
  if (seen < 10) found.push(`only ${seen} elements could be measured`);
  return [...new Set(found)];
};

/** Controls that something else covers, once each has been scrolled into view. */
const covered = async () => {
  const found = [];
  let seen = 0;
  for (const el of /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll('main a[href], main button, .foot a'))) {
    if (el.closest('.rail, .ins-cover, [aria-hidden="true"], dialog') /* the capture sits under its sheet by design */ || !el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || el.getBoundingClientRect().width < 2) continue;
    el.scrollIntoView({ block: 'center', behavior: 'instant' });
    const box = el.getClientRects()[0], hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    seen++;
    if (!hit || !el.contains(hit)) found.push(`"${(el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 40)}" is under ${hit ? `${hit.tagName.toLowerCase()}.${hit.className}` : 'the edge of the screen'}`);
  }
  scrollTo(0, 0);
  return seen ? found : ['no control could be tried'];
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
      if ([WIDTHS[0], 861, 1440].includes(width)) expect(await page.evaluate(covered), `${route} at ${width}px`).toEqual([]);
    }
  });
}

/** What axe finds: every WCAG A and AA rule, and one more that checks a name holds the visible text.
 *  Two runs, because in one the list of rules would replace the list of tags. @param {Page} page */
const axe = async (page) => {
  const runs = [new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']), new AxeBuilder({ page }).withRules(['label-content-name-mismatch'])];
  const found = [];
  for (const run of runs) for (const v of (await run.analyze()).violations) found.push(`${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
  return found;
};

test('the accessibility scan reports a missing name, a missing alt, faint text and a wrong label', async ({ page }) => {
  await page.goto('/404.html');
  await page.evaluate(() => document.body.insertAdjacentHTML('beforeend', '<div style="background: #000"><button></button><img src="/favicon.svg"><p style="color: #333">Faint</p><button aria-label="Other">Shown</button></div>'));
  const rules = (await axe(page)).map((line) => line.split(':')[0]);
  expect(rules).toEqual(expect.arrayContaining(['button-name', 'image-alt', 'color-contrast', 'label-content-name-mismatch']));
});

for (const route of ROUTES) {
  for (const width of [390, 1440]) {
    test(`${route} passes axe at ${width}px`, async ({ page }) => {
      test.setTimeout(90_000); // up to eight scans of a large page
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.setViewportSize({ width, height: 900 });
      await page.goto(route);
      await page.evaluate(() => document.fonts.ready);
      expect(await axe(page), 'at rest').toEqual([]);
      await page.getByRole('button', { name: 'check me out' }).press('Enter');
      expect(await axe(page), 'with the contact menu open').toEqual([]);
      await page.keyboard.press('Escape');
      const panel = page.locator('.rv').first();
      if (await panel.count()) {
        await panel.hover();
        await expect(panel.locator('.rv-tog')).toHaveAttribute('aria-expanded', 'true');
        await expect.poll(() => panel.locator('.dia, li > p').first().evaluate((el) => getComputedStyle(el).opacity)).toBe('1');
        expect(await axe(page), 'with a panel open').toEqual([]);
      }
      const details = page.locator('.is-current .details');
      if (await details.count()) {
        await details.press('Enter');
        await expect(page.locator('dialog[open]')).toBeVisible();
        expect(await axe(page), 'with project details open').toEqual([]);
      }
    });
  }
}

/** The text on the screen now that is too faint for what is really drawn behind it (WCAG AA: 4.5:1,
 *  3:1 when large), which axe cannot tell over a canvas, a picture or glass. The page is
 *  photographed with and without its text. Each line's colour is judged against the brightest
 *  twentieth of the pixels under it, and the line must really show in that colour: a fade or a
 *  cover over it would leave less of a difference between the two pictures. @param {Page} page @param {string} [within] Only the text in here. */
const faint = async (page, within = 'body') => {
  const before = await sharp(await page.screenshot()).removeAlpha().raw().toBuffer();
  const lines = await page.evaluate((within) => {
    const rgba = (/** @type {string} */ colour) => {
      const cv = document.createElement('canvas'); cv.width = cv.height = 1;
      const ctx = /** @type {CanvasRenderingContext2D} */ (cv.getContext('2d', { willReadFrequently: true })); ctx.fillStyle = colour; ctx.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data; return [r, g, b, a / 255];
    };
    const found = [], walker = document.createTreeWalker(/** @type {Element} */ (document.querySelector(within)), NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const el = node.parentElement, words = node.textContent?.trim();
      if (!el || !words || el.closest('script, style, [aria-hidden="true"], :disabled') || !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
      const style = getComputedStyle(el), size = parseFloat(style.fontSize), range = document.createRange();
      let shows = 1; for (let up = /** @type {Element | null} */ (el); up; up = up.parentElement) shows *= Number(getComputedStyle(up).opacity);
      const [r, g, b, a] = rgba(el instanceof SVGElement ? style.fill : style.webkitTextFillColor || style.color);
      range.selectNodeContents(node);
      const frames = []; // whatever clips or scrolls it
      for (let up = /** @type {Element | null} */ (el); up && up !== document.body; up = up.parentElement) if (getComputedStyle(up).overflow !== 'visible') frames.push(up);
      for (const box of range.getClientRects()) {
        if (box.width < 3 || box.height < 3 || box.left < 0 || box.right > innerWidth || box.top < 0 || box.bottom > innerHeight) continue;
        const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
        if (!hit || !(el.contains(hit) || hit.contains(el))) continue; // clipped away, or under something
        if (frames.some((f) => { const r = f.getBoundingClientRect(); return box.top < r.top - 1 || box.bottom > r.bottom + 1 || box.left < r.left - 1 || box.right > r.right + 1; })) continue;
        // Text fades by design where the page passes under the header and at a scroller's edges.
        const near = (/** @type {Element} */ f) => { const r = f.getBoundingClientRect(), x = f.scrollWidth > f.clientWidth + 1, y = f.scrollHeight > f.clientHeight + 1; const item = el.closest('li, a')?.getBoundingClientRect(); return (x && item && (item.left < r.left - 1 || item.right > r.right + 1)) || (y && (box.top - r.top < 30 || r.bottom - box.bottom < 30)); };
        const fades = (scrollY > 0 && box.top < 130) || frames.some(near);
        found.push({ fades, words: words.slice(0, 40), rgb: [r, g, b], a: a * shows, needs: size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700) ? 3 : 4.5, box: { x: box.x, y: box.y, w: box.width, h: box.height } });
      }
    }
    document.head.insertAdjacentHTML('beforeend', '<style data-no-text>* { color: transparent !important; -webkit-text-fill-color: transparent !important; text-shadow: none !important; transition: none !important; } svg :is(text, tspan) { fill: transparent !important; }</style>');
    return found;
  }, within);
  const { data, info } = await sharp(await page.screenshot()).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  await page.evaluate(() => document.querySelector('[data-no-text]')?.remove());
  const linear = (/** @type {number} */ c) => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4);
  const light = (/** @type {number[]} */ [r, g, b]) => 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
  const k = info.width / (page.viewportSize()?.width ?? info.width), found = [];
  for (const { fades, words, rgb, a, needs, box } of lines) {
    const under = [], change = [];
    for (let y = Math.ceil(box.y * k); y < (box.y + box.h) * k - 1; y++) for (let x = Math.ceil(box.x * k); x < (box.x + box.w) * k - 1; x += 2) { const p = (y * info.width + x) * 3; under.push([data[p], data[p + 1], data[p + 2]]); change.push(Math.max(...[0, 1, 2].map((c) => Math.abs(data[p + c] - before[p + c])))); }
    if (!under.length) continue;
    const back = under.sort((m, n) => light(m) - light(n))[Math.floor(under.length * 0.95)], text = rgb.map((c, i) => c * a + back[i] * (1 - a));
    const [hi, lo] = [light(text), light(back)].sort((m, n) => n - m), ratio = (hi + 0.05) / (lo + 0.05);
    if (ratio < needs) found.push(`"${words}" has ${ratio.toFixed(2)}:1, needs ${needs}:1`);
    const due = Math.max(...text.map((c, i) => Math.abs(c - back[i]))), shows = change.sort((m, n) => m - n)[Math.floor(change.length * 0.995)];
    // Thin letters never quite reach their colour; under 95% something lies over them, and what is
    // left must be enough by itself.
    const share = Math.min(1, shows / due), seen = text.map((c, i) => back[i] + (c - back[i]) * share), [top, foot] = [light(seen), light(back)].sort((m, n) => n - m);
    if (!fades && share < 0.95 && (top + 0.05) / (foot + 0.05) < needs) found.push(`"${words}" shows at ${Math.round(100 * share)}% of its colour`);
  }
  return { found, lines: lines.length, words: lines.map((line) => line.words) };
};

test.describe('text is readable over what is behind it', { tag: '@chromium' }, () => {
  test.beforeEach(({ page }) => page.emulateMedia({ reducedMotion: 'reduce' }));

  test('the check reports faint text on a picture and on glass', async ({ page }) => {
    await page.goto('/404.html');
    await page.evaluate(() => document.body.insertAdjacentHTML('beforeend', `<div style="position: fixed; inset: 0 0 auto; z-index: 9; height: 200px; background: linear-gradient(#ddd, #ddd)"><p style="margin: 90px 20px 0; color: rgb(255 255 255)">White on a picture</p>
      <p style="position: absolute; top: 140px; left: 20px; background: rgb(0 0 0 / .2); color: rgb(255 255 255 / .9)">White on thin glass</p><p style="position: absolute; top: 10px; left: 20px; color: #000">Black on a picture</p>
      <p style="position: absolute; top: 40px; left: 20px; color: #000; mask-image: linear-gradient(rgb(0 0 0 / .3) 0 0)">Black behind a fade</p>
      <div style="position: absolute; top: 60px; left: 20px; width: 200px; background: #000"><p style="margin: 0; color: rgb(153 153 153); mask-image: linear-gradient(rgb(0 0 0 / .7) 0 0)">Dimmed a little</p></div>
      <div style="position: absolute; top: 0; left: 400px; width: 300px; height: 190px; overflow-y: auto"><p style="margin: 80px 0 600px; color: #000; mask-image: linear-gradient(rgb(0 0 0 / .3) 0 0)">Faded in a scroller</p></div></div>`));
    const { found } = await faint(page);
    expect(found.map((line) => line.split('"')[1])).toEqual(expect.arrayContaining(['White on a picture', 'White on thin glass', 'Black behind a fade', 'Faded in a scroller', 'Dimmed a little']));
    expect(found.join()).not.toContain('Black on a picture');
  });

  for (const route of ROUTES) {
    test(`${route} at every scroll position`, async ({ page }) => {
      for (const width of [390, 1280]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(route);
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(800); // the glass takes its tint 700 ms in
        const end = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
        let read = 0;
        for (let y = 0; ; y = Math.min(end, y + 700)) {
          await page.evaluate((top) => scrollTo({ top, behavior: 'instant' }), y);
          await page.waitForTimeout(120);
          await painted(page);
          const { found, lines } = await faint(page);
          expect(found, `${route} at ${width}px, scrolled ${y}`).toEqual([]);
          read += lines;
          if (y >= end) break;
        }
        expect(read, 'lines of text read').toBeGreaterThan(5);
      }
    });
  }

  test('every project on the Projects page, both tabs, and its details', async ({ page }) => {
    test.setTimeout(120_000); // some 50 pictures of the page
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/projects/');
    await page.evaluate(() => document.fonts.ready);
    await page.locator('.ins').evaluate((el) => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
    for (const row of await page.locator('.ins-pick').all()) {
      const name = (await row.textContent())?.trim();
      await row.dispatchEvent('click', { detail: 1 });
      await page.locator('.is-current .desk').evaluate((img) => /** @type {HTMLImageElement} */ (img).decode());
      for (const tab of await page.locator('.is-current [role=tab]').all()) {
        await tab.dispatchEvent('click', { detail: 1 });
        await page.waitForTimeout(150); // the tint follows the picture 60 ms after it loads
        const { found, lines } = await faint(page);
        expect(found, `${name}, ${await tab.textContent()}`).toEqual([]);
        expect(lines).toBeGreaterThan(10);
      }
      await page.locator('.is-current .details').press('Enter');
      const details = await faint(page, 'dialog[open]');
      expect(details.found, `${name}, details`).toEqual([]);
      expect(details.lines, `${name}: its details were read`).toBeGreaterThan(5);
      await page.keyboard.press('Escape');
    }
  });

  /** How an icon stands out from the brightest of what is behind it. @param {import('@playwright/test').Locator} button */
  const icon = async (button) => {
    const linear = (/** @type {number} */ v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4), light = (/** @type {number[]} */ [r, g, b]) => 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
    const ink = await button.evaluate((el) => {
      const svg = [...el.querySelectorAll('svg')].find((one) => one.checkVisibility({ opacityProperty: true, visibilityProperty: true })); if (!svg) throw new Error('No icon shows');
      const cv = document.createElement('canvas'); cv.width = cv.height = 1; const ctx = /** @type {CanvasRenderingContext2D} */ (cv.getContext('2d'));
      ctx.fillStyle = getComputedStyle(svg).color; ctx.fillRect(0, 0, 1, 1); const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
      let shows = 1; for (let up = /** @type {Element | null} */ (svg); up; up = up.parentElement) shows *= Number(getComputedStyle(up).opacity);
      return { rgb: [r, g, b], a: a / 255 * shows };
    });
    await button.evaluate((el) => { for (const svg of el.querySelectorAll('svg')) svg.style.visibility = 'hidden'; });
    const { data } = await sharp(await button.screenshot()).extract({ left: 11, top: 11, width: 18, height: 18 }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    await button.evaluate((el) => { for (const svg of el.querySelectorAll('svg')) svg.style.visibility = ''; });
    const under = []; for (let p = 0; p < data.length; p += 3) under.push([data[p], data[p + 1], data[p + 2]]);
    const back = under.sort((a, b) => light(a) - light(b))[Math.floor(under.length * 0.95)], seen = ink.rgb.map((c, i) => c * ink.a + back[i] * (1 - ink.a));
    return (light(seen) + 0.05) / (light(back) + 0.05);
  };

  test('the controls that lie on a project picture', async ({ page }) => {
    test.setTimeout(150_000);
    for (const width of [390, 1280]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto('/projects/');
      await page.waitForTimeout(800);
      for (const row of await page.locator('.ins-pick').all()) {
        const name = `${(await row.textContent())?.trim()} at ${width}px`;
        await row.dispatchEvent('click', { detail: 1 });
        await page.locator('.is-current .desk').evaluate((img) => /** @type {HTMLImageElement} */ (img).decode());
        await page.locator('.ins-panel').evaluate((el) => scrollTo({ top: el.getBoundingClientRect().top + scrollY - 96, behavior: 'instant' }));
        await page.mouse.move(1, 1);
        await painted(page);
        const buttons = page.locator('.ins-ctl button, .is-current .flip-hint');
        expect(await buttons.count()).toBe(4);
        for (const button of await buttons.all()) expect(await icon(button), `${name}, ${await button.getAttribute('aria-label') ?? 'flip'}`).toBeGreaterThan(3);
        await page.locator('.ins-next').hover();
        expect(await icon(page.locator('.ins-next')), `${name}, hovered`).toBeGreaterThan(3);
        await page.locator('.is-current .details').press('Enter');
        await page.locator('dialog[open] .pm-media img').evaluate((img) => /** @type {HTMLImageElement} */ (img).decode());
        expect(await icon(page.locator('dialog[open] .pm-close')), `${name}, Close with focus`).toBeGreaterThan(3);
        const pause = page.locator('dialog[open] .pm-play');
        if (await pause.count()) { // it hides under reduced motion, which these tests ask for
          await pause.evaluate((el) => { el.style.display = 'grid'; });
          expect(await icon(pause), `${name}, pause`).toBeGreaterThan(3);
        }
        await page.keyboard.press('Escape');
      }
    }
  });

  test('a button and a menu row while the glare passes over them', async ({ page }) => {
    test.setTimeout(120_000);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/services/');
    await page.waitForTimeout(1500);
    /** Looks at ten moments of the sweep. @param {string} target */
    const swept = async (target) => {
      for (let step = 1; step <= 10; step++) {
        const at = await page.locator(target).evaluate((el, share) => { const glare = el.getAnimations().find((a) => /** @type {any} */ (a).animationName === 'fx-glare'); if (!glare) return false; glare.pause(); glare.currentTime = share * 850; return true; }, step / 11);
        expect(at, `the glare runs on ${await page.locator(target).textContent()}`).toBe(true);
        await page.waitForTimeout(300); // the text is back from the last picture taken without it
        const { found, lines } = await faint(page, target);
        expect(lines).toBeGreaterThan(0);
        expect(found, `${target}, ${step} of 10`).toEqual([]);
      }
    };
    await page.locator('.svc-tier a.btn').first().evaluate((el) => { el.id = 'under-test'; el.scrollIntoView({ block: 'center', behavior: 'instant' }); });
    await page.locator('#under-test').hover();
    await page.waitForTimeout(700); // its tier has opened, which moved it
    await page.locator('#under-test').hover();
    await page.waitForTimeout(700); // the tint and the colour have changed
    await swept('#under-test');
    await page.getByRole('button', { name: 'check me out' }).press('Enter');
    await page.waitForTimeout(900);
    await page.locator('#contact-menu > a').first().evaluate((el) => { document.getElementById('under-test')?.removeAttribute('id'); el.id = 'under-test'; });
    await swept('#under-test');
    // The same row over the brightest project picture, on a narrow screen.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/projects/#fundsicles');
    const picture = page.locator('.is-current .desk');
    await picture.evaluate((img) => /** @type {HTMLImageElement} */ (img).decode());
    await picture.evaluate((img) => scrollTo({ top: img.getBoundingClientRect().top + scrollY - 90, behavior: 'instant' }));
    await page.getByRole('button', { name: 'check me out' }).press('Enter');
    await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown');
    await page.waitForTimeout(1200);
    await page.locator('#contact-menu > :focus').evaluate((el) => { el.id = 'under-test'; });
    await swept('#under-test');
  });

  test('the contact menu over a page of text', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    for (const [route, y] of /** @type {[string, number][]} */ ([['/', 900], ['/projects/', 300], [CASES[0], 700]])) {
      await page.goto(route);
      await page.evaluate((top) => scrollTo({ top, behavior: 'instant' }), y);
      await page.waitForTimeout(800);
      await page.getByRole('button', { name: 'check me out' }).press('Enter');
      await painted(page); await painted(page);
      const { found, words } = await faint(page);
      expect(found, route).toEqual([]);
      expect(words, 'rows read in the menu').toEqual(expect.arrayContaining(['Email me', 'Copy email address']));
    }
    // A narrow screen, where the menu lies over a project's picture: each row in turn, highlighted.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/projects/#fundsicles');
    const picture = page.locator('.is-current .desk');
    await picture.evaluate((img) => /** @type {HTMLImageElement} */ (img).decode());
    await picture.evaluate((img) => scrollTo({ top: img.getBoundingClientRect().top + scrollY - 90, behavior: 'instant' }));
    await page.waitForTimeout(800);
    await page.getByRole('button', { name: 'check me out' }).press('Enter');
    const rows = await page.locator('#contact-menu > *').count();
    for (let i = 0; i < rows; i++) {
      await painted(page); await painted(page);
      const { found, lines } = await faint(page, '#contact-menu');
      expect(found, `row ${i + 1} over a bright picture`).toEqual([]);
      expect(lines).toBeGreaterThanOrEqual(rows);
      await page.keyboard.press('ArrowDown');
    }
  });
});

test('page headings share one typeface, weight and letter spacing', async ({ page }) => {
  const styles = new Map();
  for (const route of ROUTES) {
    await page.goto(route);
    styles.set(route, await page.locator('h1').evaluate((h1) => { const s = getComputedStyle(h1); return `${s.fontFamily} ${s.fontWeight} ${(parseFloat(s.letterSpacing) / parseFloat(s.fontSize)).toFixed(3)}em`; }));
  }
  expect([...new Set(styles.values())], JSON.stringify([...styles])).toHaveLength(1);
});

for (const { route, selector, widths } of [
  { route: '/', selector: '.rail > li:not([data-rail-copy]) a', widths: [1440, 667] },
  { route: '/projects/fundsicles/', selector: '.case-toc a', widths: [390, 320] },
]) {
  test(`${route} keeps every tabbed link inside its scrolling row`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    for (const width of widths) {
      await page.setViewportSize({ width, height: width === 667 ? 320 : 850 });
      await page.goto(route);
      await page.evaluate(() => document.fonts.ready);
      const links = page.locator(selector);
      expect(await links.count()).toBeGreaterThan(2);
      await page.keyboard.press('Tab');
      await links.first().focus();
      for (const [i, link] of (await links.all()).entries()) {
        if (i) await page.keyboard.press('Tab');
        await expect(link).toBeFocused();
        await painted(page);
        const room = await link.evaluate((el) => {
          const row = /** @type {Element} */ (el.closest('.rail, .case-toc')).getBoundingClientRect();
          const box = el.getBoundingClientRect();
          return Math.min(box.left - row.left, row.right - box.right);
        });
        expect(room, `${await link.innerText()} at ${width}px`).toBeGreaterThanOrEqual(5);
      }
    }
  });
}
