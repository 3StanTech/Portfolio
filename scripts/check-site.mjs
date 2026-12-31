// Checks the built site and the files around it: things a type or a lint rule cannot see and a
// browser is not needed for. Run `npm run build` first, then `npm run check:site`.
// Each check pushes plain sentences to `problems`; any problem fails the run.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { parse as parseHtml } from 'node-html-parser';
import sharp from 'sharp';
import { parse as parseToml } from 'smol-toml';
import { contact } from '../src/data/contact.ts';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (/** @type {string} */ path) => readFileSync(join(root, path), 'utf8');
const files = (/** @type {string} */ dir) => readdirSync(join(root, dir), { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile() && f.name !== '.DS_Store').map((f) => join(f.parentPath, f.name).slice(root.length));

/** @type {string[]} */
const problems = [];
const fail = (/** @type {string} */ where, /** @type {string} */ what) => problems.push(`${where}: ${what}`);

if (!existsSync(join(root, 'dist/index.html'))) {
  console.error('No dist/: run `npm run build` first.');
  process.exit(1);
}

const pages = files('dist').filter((f) => f.endsWith('.html')).map((file) => {
  const html = read(file), url = file.replace(/^dist/, '').replace(/index\.html$/, '');
  return { file, url, html, dom: parseHtml(html, { comment: false }) };
});
const siteFiles = new Set(files('dist').map((f) => f.replace(/^dist/, '')));
const idsOf = new Map(pages.map((p) => [p.url, new Set(p.dom.querySelectorAll('[id]').map((el) => el.id))]));
const text = (/** @type {import('node-html-parser').HTMLElement} */ el) => el.text.replace(/\s+/g, ' ').trim();
const origin = new URL(parseHtml(read('dist/index.html')).querySelector('link[rel=canonical]')?.getAttribute('href') ?? 'x:').origin;

// A host switch must update every address search engines follow.
const sitemap = '/sitemap-index.xml';
if (!read('dist/robots.txt').split(/\r?\n/).includes(`Sitemap: ${origin}${sitemap}`)) fail('robots.txt', 'does not point at the sitemap on this host');
const locations = (/** @type {string} */ path) => parseHtml(read(`dist${path}`)).querySelectorAll('loc').map(text);
const listed = locations(sitemap).flatMap((link) => {
  const url = new URL(link);
  if (url.origin !== origin || !siteFiles.has(url.pathname)) { fail(sitemap, `unknown sitemap ${link}`); return []; }
  return locations(url.pathname);
});
const expected = new Set(pages.filter(({ url }) => url !== '/404.html').map(({ url }) => origin + url));
for (const link of listed) if (!expected.delete(link)) fail(sitemap, `unexpected or repeated page ${link}`);
for (const link of expected) fail(sitemap, `missing page ${link}`);

// ---------- Every page ----------
/** Estimated compressed bytes for the initial view, including the largest project preview. Slow 4G moves about 200 KB a second,
 *  so this is what keeps every page under one second there (tests/speed.spec.js times it). */
const PAGE_BUDGET = 125_000;
const size = (/** @type {string} */ url) => {
  const body = readFileSync(join(root, 'dist', url));
  return /\.(js|css|svg|html)$/.test(url) ? gzipSync(body).length : body.length;
};
/** The width in CSS pixels a `sizes` attribute gives a picture on a 390 px phone. */
const slot = (/** @type {string} */ sizes) => {
  for (const part of sizes.split(/,(?![^(]*\))/)) {
    const [, max, length] = part.trim().match(/^(?:\(max-width: (\d+)px\) )?(.+)$/) ?? [];
    if (max && Number(max) < 390) continue;
    const sum = length?.replace(/^calc\((.+)\)$/, '$1') ?? '', terms = sum.match(/(?:^|[+-] )[\d.]+(?:px|vw|rem)/g);
    if (terms?.join(' ') !== sum) break;
    return terms.reduce((sum, term) => { const n = parseFloat(term.replace(' ', '')); return sum + n * (term.endsWith('vw') ? 3.9 : term.endsWith('rem') ? 16 : 1); }, 0);
  }
  throw new Error(`sizes="${sizes}" is in a form this check cannot read`);
};
/** The file a phone with three screen pixels to one takes from an <img> or a <source>.
 *  @param {import('node-html-parser').HTMLElement} el @param {string} sizes */
const picked = (el, sizes) => {
  const set = (el.getAttribute('srcset') ?? '').split(',').map((s) => s.trim().split(/\s+/)).filter(([src]) => src).map(([src, w]) => ({ src, w: parseInt(w) })).sort((a, b) => a.w - b.w);
  if (sizes && set.some(({ w }) => !(w > 0))) throw new Error(`srcset="${el.getAttribute('srcset')}" is in a form this check cannot read`);
  if (!set.length || !sizes) return set.at(-1)?.src ?? el.getAttribute('src') ?? '';
  return (set.find(({ w }) => w >= slot(sizes) * 3) ?? set[set.length - 1]).src;
};
const allCss = files('src/styles').filter((f) => f.endsWith('.css')).map(read).join('\n').replace(/\/\*[\s\S]*?\*\//g, '');
/** What is set in the serif: its font loads on any page that has one of these. */
const serif = [...allCss.matchAll(/([^{}]+)\{[^{}]*var\(--f-accent\)/g)].map((m) => m[1].trim());
const titles = new Map();
for (const { file, url, html, dom } of pages) {
  const all = (/** @type {string} */ s) => dom.querySelectorAll(s);
  const attr = (/** @type {string} */ s, /** @type {string} */ name) => dom.querySelector(s)?.getAttribute(name);
  const is404 = url === '/404.html';

  // Ids, and everything that points at one.
  const ids = all('[id]').map((el) => el.id);
  for (const id of new Set(ids.filter((id, i) => ids.indexOf(id) !== i))) fail(file, `id "${id}" is used more than once`);
  for (const name of ['aria-controls', 'aria-labelledby', 'aria-describedby', 'for']) {
    for (const el of all(`[${name}]`)) for (const id of (el.getAttribute(name) ?? '').split(/\s+/)) if (!ids.includes(id)) fail(file, `${name}="${id}" points at nothing`);
  }
  for (const use of all('use')) if (!ids.includes((use.getAttribute('href') ?? '').slice(1))) fail(file, `icon ${use.getAttribute('href')} is not in the sprite`);

  // Links and files inside the site.
  for (const a of all('a[href]')) {
    const href = (a.getAttribute('href') ?? '').trim(), to = new URL(href, `${origin}${url}`), label = a.getAttribute('aria-label') ?? text(a), shown = text(a);
    if (!label) fail(file, `link to ${href} has no name`);
    if (shown && !label.toLowerCase().includes(shown.toLowerCase())) fail(file, `link name "${label}" leaves out its visible text "${shown}"`);
    if (a.getAttribute('target') === '_blank') {
      if (!/opens in new tab\)$/.test(label)) fail(file, `link "${label}" opens a new tab without saying so`);
      if (!a.getAttribute('rel')?.includes('noopener')) fail(file, `link "${label}" needs rel="noopener"`);
    }
    if (to.protocol === 'mailto:' && (decodeURIComponent(to.pathname) !== contact.email || [...to.searchParams.keys()].some((name) => /^(to|cc|bcc)$/i.test(name)))) fail(file, `${href} is not the contact address`);
    if (to.protocol === 'tel:' && href !== contact.phoneHref) fail(file, `${href} is not the contact number`);
    if (!['https:', 'mailto:', 'tel:'].includes(to.protocol)) fail(file, `${href} is not https`);
    if (to.origin !== origin) continue;
    const target = to.pathname;
    if (!siteFiles.has(target.endsWith('/') ? `${target}index.html` : target)) fail(file, `${href} leads to no page (links end in a slash)`);
    else if (to.hash && !idsOf.get(target)?.has(decodeURIComponent(to.hash.slice(1)))) fail(file, `${href} points at no section`);
  }
  const assets = [...all('img'), ...all('source')].flatMap((el) => [el.getAttribute('src'), ...(el.getAttribute('srcset') ?? '').split(',').map((s) => s.trim().split(' ')[0])])
    .concat(all('link[href]:not([rel=canonical])').map((el) => el.getAttribute('href')), all('script[src]').map((el) => el.getAttribute('src')), [...html.matchAll(/url\(["']?(\/[^)"']+)/g)].map((m) => m[1]));
  for (const asset of assets) if (asset && !siteFiles.has(asset.split('?')[0])) fail(file, `${asset} is missing from the build`);

  // Head.
  const title = text(dom.querySelector('title') ?? dom);
  if (titles.has(title)) fail(file, `shares its title with ${titles.get(title)}`);
  titles.set(title, file);
  if (!/(^Tristan Dolfo \| | \| Tristan Dolfo$)/.test(title)) fail(file, `title "${title}" does not carry the site name`);
  if (all('h1').length !== 1) fail(file, `has ${all('h1').length} h1 headings`);
  const robots = all('meta').filter((m) => /^(robots|googlebot)$/i.test(m.getAttribute('name') ?? '')).flatMap((m) => (m.getAttribute('content') ?? '').toLowerCase().split(/[\s,]+/));
  if (is404 !== robots.some((word) => word === 'noindex' || word === 'none')) fail(file, 'only the 404 page is kept out of search');
  if (!is404 && attr('link[rel=canonical]', 'href') !== `${origin}${url}`) fail(file, 'canonical is not its own URL');
  if (!is404 && attr('meta[property="og:url"]', 'content') !== origin + url) fail(file, 'share URL is not the canonical URL');
  const card = new URL(attr('meta[property="og:image"]', 'content') ?? 'x:');
  if (attr('meta[name="twitter:image"]', 'content') !== card.href) fail(file, 'share image differs between platforms');
  const meta = card.origin === origin && siteFiles.has(card.pathname) ? await sharp(join(root, 'dist', card.pathname)).metadata() : null;
  if (meta?.format !== 'png' || meta.width !== 1200 || meta.height !== 630) fail(file, `share image ${card} is not a 1200 x 630 PNG on this site`);

  // Loading: styles inline, one script file, no second hop, and only fonts the first screen uses.
  if (all('link[rel=stylesheet]').length) fail(file, 'has a stylesheet request before first paint');
  const scripts = all('script[src]').map((el) => el.getAttribute('src') ?? '');
  if (scripts.length > 1) fail(file, `loads ${scripts.length} script files; import page scripts in Base.astro`);
  for (const src of scripts) if (/(^|[;}])import\s*["'{*\w]/.test(read(`dist${src}`))) fail(file, `${src} statically imports a second file`);
  const preloads = all('link[rel=preload][as=font]').map((el) => el.getAttribute('href') ?? '');
  if (preloads.some((f) => f.includes('dm-serif')) !== Boolean(dom.querySelector('h1 .accent'))) fail(file, 'accentHeading must match whether the h1 has an accent word');
  const lazy = (/** @type {import('node-html-parser').HTMLElement} */ img) => img.getAttribute('loading') === 'lazy';
  // Once as a browser that reads AVIF gets the page, and once as one that does not.
  const eager = (/** @type {boolean} */ avif) => all('img').filter((img) => !lazy(img)).map((img) => {
    const sources = img.parentNode?.rawTagName === 'picture' ? img.parentNode.querySelectorAll('source').filter((s) => !/prefers-reduced-motion/.test(s.getAttribute('media') ?? '') && (avif || s.getAttribute('type') !== 'image/avif')) : [];
    const from = sources[0] ?? img;
    if (from.getAttribute('media')) throw new Error(`The weight check cannot tell when a phone takes media="${from.getAttribute('media')}"`);
    return picked(from, from.getAttribute('sizes') ?? img.getAttribute('sizes') ?? '');
  });
  const fonts = [...siteFiles].filter((f) => /geist-mono.*500.*woff2$/.test(f) || (/dm-serif.*basic.*woff2$/.test(f) && serif.some((s) => dom.querySelector(s))));
  // And the full Geist files, for characters the small one leaves out: as in the browser, the last rule that holds one serves it.
  const faces = [...html.matchAll(/@font-face\s*\{([^}]*Geist Variable[^}]*)\}/g)].map(([, rule]) => ({ file: rule.match(/url\(["']?([^)"']+)/)?.[1] ?? '', holds: (rule.match(/unicode-range:([^;]+)/)?.[1] ?? 'U+0-10FFFF').split(',').map((range) => range.trim().slice(2).split('-')).map(([from, to = from]) => [parseInt(from.replaceAll('?', '0'), 16), parseInt(to.replaceAll('?', 'f'), 16)]) }));
  for (const sign of new Set(text(dom.querySelector('body') ?? dom))) { const at = sign.codePointAt(0) ?? 0, face = faces.findLast(({ holds }) => holds.some(([from, to]) => at >= from && at <= to)); if (face?.file) fonts.push(face.file); }
  // Any project can be the first view through a deep link. Budget the largest selected
  // preview even though native lazy loading now skips the other, hidden builds.
  const preview = Math.max(0, ...all('img.desk[loading=lazy]').map((img) => size(picked(img, img.getAttribute('sizes') ?? ''))));
  for (const avif of [true, false]) {
    const weight = gzipSync(html).length + preview + [...new Set([...preloads, ...fonts, ...scripts, ...eager(avif)])].reduce((sum, f) => sum + size(f), 0);
    if (process.env.WEIGHTS) console.log(file, avif ? 'avif' : 'no avif', weight);
    if (weight > PAGE_BUDGET) fail(file, `needs ${Math.round(weight / 1000)} KB to load${avif ? '' : ' in a browser without AVIF'}; the budget is ${PAGE_BUDGET / 1000} KB`);
  }

  // A picture that moves has a still twin for visitors who ask for less motion.
  for (const img of all('img')) {
    const src = img.getAttribute('src') ?? '';
    if (!/\.(gif|webp|avif|png)$/.test(src) || !siteFiles.has(src)) continue;
    const { pages: frames = 1 } = await sharp(join(root, 'dist', src)).metadata();
    if (frames < 2) continue;
    const twin = img.parentNode?.querySelector('source[media="(prefers-reduced-motion: reduce)"]'), still = (twin?.getAttribute('srcset') ?? '').trim().split(/[\s,]+/)[0];
    if (!siteFiles.has(still) || ((await sharp(join(root, 'dist', still)).metadata()).pages ?? 1) > 1) fail(file, `${src} moves and has no still version (coverStill)`);
  }

  // Copy.
  const words = parseHtml(dom.querySelector('body')?.toString() ?? '', { blockTextElements: { script: false, style: false } }); // without what scripts hold
  const copy = [text(words), ...['alt', 'aria-label', 'title', 'placeholder'].flatMap((name) => all(`[${name}]`).map((el) => el.getAttribute(name) ?? '')), title, ...all('meta[name=description], meta[property^="og:"], meta[name^="twitter:"]').map((el) => el.getAttribute('content') ?? '')].join('\n');
  if (copy.includes('\u2014')) fail(file, 'has an em dash in its copy');
  const jargon = copy.match(/\b(mobile|phone)-first\b/i);
  if (jargon) fail(file, `says "${jargon[0]}" in its copy`);
  for (const [mail] of copy.matchAll(/[\w.+-]+@[\w-]+(?:\.(?:[a-z]+|[A-Z]+))+/g)) if (mail !== contact.email) fail(file, `shows ${mail}, not the contact address`);
}

// ---------- Contact details have one source ----------
const sources = files('src').filter((f) => /\.(astro|ts|js|css|md)$/.test(f) && !f.startsWith('src/vendor/'));
for (const file of sources.filter((f) => f !== 'src/data/contact.ts')) {
  for (const value of [contact.email, contact.phoneDisplay, contact.phoneE164, contact.facebook, contact.resumeHref, contact.defaultSubject, `${contact.github}'`, `${contact.github}"`]) {
    if (read(file).includes(value)) fail(file, `repeats "${value}"; import it from src/data/contact.ts`);
  }
}
for (const value of [contact.email]) if (!read('public/og-image.svg').includes(value)) fail('public/og-image.svg', `does not show ${value}`);

// ---------- Styles: every token and class is defined and used ----------
const styles = sources.filter((f) => f.endsWith('.css')), css = styles.map(read).join('\n').replace(/\/\*[\s\S]*?\*\//g, '');
const markup = sources.filter((f) => /\.(astro|ts|js)$/.test(f)).map(read).join('\n'), vendor = files('src/vendor').map(read).join('\n');
const scripted = markup + vendor;
const defined = new Set([...(css + vendor).matchAll(/(?<![\w-])(--[\w-]+)\s*:/g), ...scripted.matchAll(/(?:setProperty\(\s*'|@property |property: ')(--[\w-]+)/g), ...markup.matchAll(/[`"'; ](--[\w-]+):/g)].map((m) => m[1]));
const used = new Set([...(css + vendor + markup).matchAll(/var\((--[\w-]+)/g), ...markup.matchAll(/(?:rgb|color)\('(--[\w-]+)'/g), ...scripted.matchAll(/getPropertyValue\('(--[\w-]+)'/g)].map((m) => m[1]));
for (const name of used) if (!defined.has(name) && !new RegExp(`var\\(${name},`).test(css + vendor)) fail('styles', `${name} is used but never defined`);
const tokens = [...read('src/styles/tokens.css').replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]);
for (const name of tokens) if (!used.has(name)) fail('src/styles/tokens.css', `${name} is never used`);
for (const name of tokens.filter((name, i) => tokens.indexOf(name) !== i)) fail('src/styles/tokens.css', `${name} is defined twice`);
const built = pages.map((p) => p.html).join('\n');
const scripts = sources.filter((f) => f.startsWith('src/scripts/')).map(read).join('\n').replace(/\/\*[\s\S]*?\*\/|(?<=^|\s)\/\/.*$/gm, '');
const inline = pages.flatMap((p) => p.dom.querySelectorAll('script:not([src])').map((el) => el.rawText)).join('\n');
const written = [...markup.matchAll(/class="([^"]*)"/g)].map((m) => m[1]).join(' '); // branches no page renders today
const quoted = [...(scripts + inline + vendor).matchAll(/'([^'\n]*)'|"([^"\n]*)"|`([^`]*)`/g)].map((m) => m[1] ?? m[2] ?? m[3]).join(' ');
const classes = new Set(`${pages.flatMap((p) => p.dom.querySelectorAll('[class]').map((el) => el.getAttribute('class'))).join(' ')} ${written} ${quoted.replace(/[^\w-]+/g, ' ')}`.split(/\s+/));
for (const name of new Set([...css.replace(/url\([^)]*\)|"[^"]*"|'[^']*'/g, '').matchAll(/\.(-?[a-z][\w-]*)/gi)].map((m) => m[1]))) {
  if (!classes.has(name)) fail('styles', `.${name} matches no markup`);
}

// Text colours keep 4.5:1 on every dark surface they sit on (WCAG AA). Glass and pictures are
// measured as drawn (tests/pages.spec.js).
const tokenCss = read('src/styles/tokens.css').replace(/\/\*[\s\S]*?\*\//g, '');
const value = (/** @type {string} */ name) => tokenCss.match(new RegExp(`(?<![\\w-])${name}:\\s*([^;]+);`))?.[1].trim() ?? '';
/** @param {string} colour @param {number[]} [under] @returns {number[]} */
const channels = (colour, under = [0, 0, 0]) => {
  const alias = colour.match(/^var\((--[\w-]+)\)$/), mix = colour.match(/^color-mix\(in srgb, var\((--[\w-]+)\) (\d+)%, transparent\)$/), rgb = colour.match(/^rgb\((\d+) (\d+) (\d+)(?: \/ ([\d.]+)(%)?)?\)$/);
  const over = (/** @type {number[]} */ top, /** @type {number} */ alpha) => top.map((c, i) => c * alpha + under[i] * (1 - alpha));
  if (alias) return channels(value(alias[1]), under);
  if (mix) return over(channels(value(mix[1]), under), Number(mix[2]) / 100);
  if (rgb) return over(rgb.slice(1, 4).map(Number), Number(rgb[4] ?? 1) / (rgb[5] ? 100 : 1));
  if (!/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(colour)) throw new Error(`The contrast check cannot read the colour "${colour}"`);
  return (colour.length === 4 ? [...colour.slice(1)].map((c) => c + c) : colour.slice(1).match(/../g) ?? []).map((c) => parseInt(c, 16));
};
const light = (/** @type {number[]} */ rgb) => { const [r, g, b] = rgb.map((c) => c / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
for (const surface of ['--page', '--stage', '--sheet']) {
  const under = channels(value(surface));
  for (const name of ['--ink', '--ink-soft', '--ink-dim', '--steel-light', '--amber', '--amber-soft', '--amber-light']) {
    const ratio = (light(channels(value(name), under)) + 0.05) / (light(under) + 0.05);
    if (!(ratio >= 4.5)) fail('src/styles/tokens.css', `${name} on ${surface} has a contrast of ${ratio.toFixed(2)}, under 4.5`);
  }
}

// ---------- Files served or shipped ----------
// Anything new at the top of the repository is a decision: notes, one-off scripts, secrets and
// local tool files have been committed here by accident before. Add a wanted one to this list.
const TOP = ['.github', '.gitignore', 'DESIGN.md', 'PRODUCT.md', 'Tristan_Dolfo_Resume.pdf', 'astro.config.mjs', 'eslint.config.js', 'knip.json', 'netlify.toml', 'package-lock.json', 'package.json', 'playwright.config.js', 'public', 'resume', 'scripts', 'src', 'stylelint.config.js', 'tests', 'tsconfig.json', 'tsconfig.scripts.json', 'vercel.json'];
const tracked = execFileSync('git', ['ls-files'], { cwd: root, encoding: 'utf8', timeout: 10_000 }).split('\n').filter(Boolean);
for (const top of new Set(tracked.map((f) => f.split('/')[0]))) if (!TOP.includes(top)) fail(top, 'is committed at the top of the repository but not expected there');
for (const file of tracked) if (/(^|\/)(\.env(\..+)?|\.DS_Store|.*\.(pem|key))$/.test(file)) fail(file, 'must not be committed');
for (const file of tracked) if (file.endsWith('.md') && !['DESIGN.md', 'PRODUCT.md'].includes(file) && !file.startsWith('src/content/')) fail(file, 'is a note; notes stay out of the repository');
const everywhere = markup + css + files('src/content').map(read).join('\n') + read('scripts/gen-og-image.mjs') + read('scripts/gen-fonts.mjs') + read('public/site.webmanifest');
const names = files('src/assets').map((f) => basename(f));
for (const name of new Set(names.filter((n, i) => names.indexOf(n) !== i))) fail(`src/assets: ${name}`, 'is the name of two files, so one could go unused unseen');
for (const file of files('src/assets')) if (!everywhere.includes(basename(file))) fail(file, 'is not used anywhere');
for (const file of files('public')) if (!new RegExp(`[/"'(]${file.slice('public/'.length).replaceAll('.', '\\.')}`).test(everywhere + css + vendor)) fail(file, 'is not used anywhere');
if (!readFileSync(join(root, 'Tristan_Dolfo_Resume.pdf')).equals(readFileSync(join(root, 'public/Tristan_Dolfo_Resume.pdf')))) fail('public/Tristan_Dolfo_Resume.pdf', 'differs from the copy at the root: run `npm run resume`');

const page = css.match(/--page:\s*([^;]+);/)?.[1];
const manifest = JSON.parse(read('public/site.webmanifest'));
const long = (/** @type {string} */ hex) => hex.length === 4 ? `#${[...hex.slice(1)].map((c) => c + c).join('')}` : hex;
for (const [where, value] of [['manifest background_color', manifest.background_color], ['manifest theme_color', manifest.theme_color], ['theme-color', built.match(/name="theme-color" content="([^"]+)"/)?.[1]]]) {
  if (long(value) !== long(page ?? '')) fail(where, `${value} is not the page colour ${page}`);
}
// The greeting in the browser's console cannot read a token, so it repeats two of them.
for (const [colour] of inline.matchAll(/#[0-9a-f]{6}\b/gi)) if (!tokenCss.toLowerCase().includes(`${colour.toLowerCase()};`)) fail('src/layouts/Base.astro', `${colour} is no longer a colour in tokens.css`);
for (const icon of manifest.icons) {
  const got = siteFiles.has(icon.src) ? await sharp(join(root, 'public', icon.src)).metadata() : null;
  if (`${got?.width}x${got?.height}` !== icon.sizes) fail('public/site.webmanifest', `${icon.src} is not a ${icon.sizes} image`);
}

// ---------- The two hosts serve the same site ----------
const netlify = /** @type {any} */ (parseToml(read('netlify.toml'))), vercel = JSON.parse(read('vercel.json'));
/** Every header each host sends, path by path, a path or a name given twice included.
 *  @param {[string, [string, string][]][]} rules */
const sent = (rules) => rules.flatMap(([path, all]) => all.map(([name, value]) => `${path} ${name.toLowerCase()}: ${value}`)).sort().join('\n');
const headers = {
  netlify: sent(netlify.headers.map((/** @type {any} */ h) => [h.for, Object.entries(h.values)])),
  vercel: sent(vercel.headers.map((/** @type {any} */ h) => [h.source.replace(/\(\.\*\)$/, '*'), h.headers.map((/** @type {any} */ x) => [x.key, x.value])])),
};
for (const [file, rules, known] of /** @type {[string, any[], string[]][]} */ ([['netlify.toml', netlify.headers, ['for', 'values']], ['vercel.json', vercel.headers, ['source', 'headers']]])) {
  for (const rule of rules) for (const key of Object.keys(rule)) if (!known.includes(key)) fail(file, `a header rule has "${key}", which this check cannot compare`);
}
if (headers.netlify !== headers.vercel) fail('vercel.json', `sends other headers than netlify.toml:\n${headers.vercel}\nagainst\n${headers.netlify}`);
// Every rule in order, since the first match wins. Netlify needs a rule for the 404 page, which must
// be its last; Vercel serves 404.html by itself. Vercel adds the slash before it matches
// (trailingSlash), so its sources end in one.
if (vercel.trailingSlash !== true || vercel.cleanUrls !== true) fail('vercel.json', 'needs cleanUrls and trailingSlash, or its addresses differ from netlify.toml');
const missing = netlify.redirects.at(-1);
if (missing?.from !== '/*' || missing.to !== '/404.html' || missing.status !== 404 || Object.keys(missing).length > 3) fail('netlify.toml', 'its last redirect must send /* to /404.html with status 404, and nothing else');
const moves = {
  netlify: netlify.redirects.slice(0, -1).map((/** @type {any} */ { from, to, status = 301, ...more }) => `${from}/ > ${to} ${status}${Object.keys(more).length ? ` ${JSON.stringify(more)}` : ''}`),
  vercel: vercel.redirects.map((/** @type {any} */ { source, destination, permanent, statusCode, ...more }) => `${source} > ${destination} ${statusCode ?? (permanent ? 301 : 302)}${Object.keys(more).length ? ` ${JSON.stringify(more)}` : ''}`),
};
if (moves.netlify.join() !== moves.vercel.join()) fail('vercel.json', `redirects differ from netlify.toml: ${moves.vercel.join(', ')} against ${moves.netlify.join(', ')}`);
for (const key of Object.keys(vercel)) if (!['buildCommand', 'outputDirectory', 'cleanUrls', 'trailingSlash', 'redirects', 'headers'].includes(key)) fail('vercel.json', `"${key}" has no counterpart checked against netlify.toml`);
if (netlify.build.command !== vercel.buildCommand || netlify.build.publish !== vercel.outputDirectory) fail('vercel.json', 'builds differently from netlify.toml');

if (problems.length) {
  console.error(problems.map((p) => `✗ ${p}`).join('\n'));
  console.error(`\n${problems.length} problem${problems.length === 1 ? '' : 's'}`);
  process.exit(1);
}
console.log(`Site checks pass: ${pages.length} pages, ${tokens.length} tokens, ${siteFiles.size} files.`);
