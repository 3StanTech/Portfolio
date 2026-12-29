// Checks the built site and the files around it: things a type or a lint rule cannot see and a
// browser is not needed for. Run `npm run build` first, then `npm run check:site`.
// Each check pushes plain sentences to `problems`; any problem fails the run.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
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

// ---------- Every page ----------
/** Bytes a phone downloads before the load event, compressed. Slow 4G moves about 200 KB a second,
 *  so this is what keeps every page under one second there (tests/speed.spec.js times it). */
const PAGE_BUDGET = 125_000;
const size = (/** @type {string} */ url) => {
  const body = readFileSync(join(root, 'dist', url));
  return /\.(js|css|svg|html)$/.test(url) ? gzipSync(body).length : body.length;
};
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
    const href = a.getAttribute('href') ?? '', label = a.getAttribute('aria-label') ?? text(a), shown = text(a);
    if (!label) fail(file, `link to ${href} has no name`);
    if (shown && !label.toLowerCase().includes(shown.toLowerCase())) fail(file, `link name "${label}" leaves out its visible text "${shown}"`);
    if (a.getAttribute('target') === '_blank') {
      if (!/opens in new tab\)$/.test(label)) fail(file, `link "${label}" opens a new tab without saying so`);
      if (!a.getAttribute('rel')?.includes('noopener')) fail(file, `link "${label}" needs rel="noopener"`);
    }
    if (href.startsWith('mailto:') && !href.startsWith(`mailto:${contact.email}`)) fail(file, `${href} is not the contact address`);
    if (href.startsWith('tel:') && href !== contact.phoneHref) fail(file, `${href} is not the contact number`);
    if (/^http:/.test(href)) fail(file, `${href} is not https`);
    if (/^(https:|mailto:|tel:)/.test(href)) continue;
    const to = new URL(href, `${origin}${url}`), target = to.pathname;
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
  if (is404 !== (attr('meta[name=robots]', 'content') === 'noindex')) fail(file, 'only the 404 page is kept out of search');
  if (!is404 && attr('link[rel=canonical]', 'href') !== `${origin}${url}`) fail(file, 'canonical is not its own URL');
  const card = new URL(attr('meta[property="og:image"]', 'content') ?? 'x:');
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
  const eager = all('img').filter((img) => !lazy(img)).map((img) => {
    const picture = img.parentNode?.rawTagName === 'picture' ? img.parentNode.querySelector('source') : null;
    const set = ((picture ?? img).getAttribute('srcset') ?? '').split(',').map((s) => s.trim().split(' ')[0]).filter(Boolean);
    return set.map((src) => ({ src, bytes: size(src) })).sort((a, b) => b.bytes - a.bytes)[0] ?? { src: img.getAttribute('src') ?? '', bytes: size(img.getAttribute('src') ?? '') };
  });
  const mono = [...siteFiles].filter((f) => /geist-mono.*500.*woff2$/.test(f));
  const weight = gzipSync(html).length + [...new Set([...preloads, ...mono, ...scripts])].reduce((sum, f) => sum + size(f), 0)
    + [...new Map(eager.map((e) => [e.src, e.bytes])).values()].reduce((sum, b) => sum + b, 0);
  if (weight > PAGE_BUDGET) fail(file, `needs ${Math.round(weight / 1000)} KB to load; the budget is ${PAGE_BUDGET / 1000} KB`);

  // Copy.
  const copy = text(dom.querySelector('body') ?? dom);
  if (copy.includes('\u2014')) fail(file, 'has an em dash in its copy');
  const jargon = copy.match(/\b(mobile|phone)-first\b/i);
  if (jargon) fail(file, `says "${jargon[0]}" in its copy`);
  for (const [mail] of copy.matchAll(/[\w.+-]+@[\w-]+\.[a-z]+/g)) if (mail !== contact.email) fail(file, `shows ${mail}, not the contact address`);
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

// Text colours keep 4.5:1 on every dark surface they sit on (WCAG AA).
const value = (/** @type {string} */ name) => css.match(new RegExp(`(?<![\\w-])${name}:\\s*([^;]+);`))?.[1].trim() ?? '';
/** @param {string} colour @param {number[]} [under] @returns {number[]} */
const channels = (colour, under = [0, 0, 0]) => {
  const alias = colour.match(/^var\((--[\w-]+)\)$/), mix = colour.match(/^color-mix\(in srgb, var\((--[\w-]+)\) (\d+)%, transparent\)$/), rgb = colour.match(/^rgb\((\d+) (\d+) (\d+)/);
  if (alias) return channels(value(alias[1]), under);
  if (mix) return channels(value(mix[1])).map((c, i) => c * Number(mix[2]) / 100 + under[i] * (1 - Number(mix[2]) / 100));
  if (rgb) return rgb.slice(1).map(Number);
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
const tracked = execFileSync('git', ['ls-files'], { cwd: root, encoding: 'utf8' }).split('\n').filter(Boolean);
for (const top of new Set(tracked.map((f) => f.split('/')[0]))) if (!TOP.includes(top)) fail(top, 'is committed at the top of the repository but not expected there');
for (const file of tracked) if (/(^|\/)(\.env(\..+)?|\.DS_Store|.*\.(pem|key))$/.test(file)) fail(file, 'must not be committed');
const everywhere = markup + css + files('src/content').map(read).join('\n') + read('scripts/gen-og-image.mjs') + read('scripts/gen-fonts.mjs') + read('public/site.webmanifest');
for (const file of files('src/assets')) if (!everywhere.includes(basename(file))) fail(file, 'is not used anywhere');
for (const file of files('public').filter((f) => extname(f) !== '.svg')) if (!everywhere.includes(basename(file)) && !css.includes(basename(file)) && !vendor.includes(basename(file))) fail(file, 'is not used anywhere');
if (!readFileSync(join(root, 'Tristan_Dolfo_Resume.pdf')).equals(readFileSync(join(root, 'public/Tristan_Dolfo_Resume.pdf')))) fail('public/Tristan_Dolfo_Resume.pdf', 'differs from the copy at the root: run `npm run resume`');

const page = css.match(/--page:\s*([^;]+);/)?.[1];
const manifest = JSON.parse(read('public/site.webmanifest'));
const long = (/** @type {string} */ hex) => hex.length === 4 ? `#${[...hex.slice(1)].map((c) => c + c).join('')}` : hex;
for (const [where, value] of [['manifest background_color', manifest.background_color], ['manifest theme_color', manifest.theme_color], ['theme-color', built.match(/name="theme-color" content="([^"]+)"/)?.[1]]]) {
  if (long(value) !== long(page ?? '')) fail(where, `${value} is not the page colour ${page}`);
}
for (const icon of manifest.icons) {
  const got = siteFiles.has(icon.src) ? await sharp(join(root, 'public', icon.src)).metadata() : null;
  if (`${got?.width}x${got?.height}` !== icon.sizes) fail('public/site.webmanifest', `${icon.src} is not a ${icon.sizes} image`);
}

// ---------- The two hosts serve the same site ----------
const netlify = /** @type {any} */ (parseToml(read('netlify.toml'))), vercel = JSON.parse(read('vercel.json'));
const byKey = (/** @type {[string, string][]} */ entries) => JSON.stringify(Object.fromEntries(entries.sort(([a], [b]) => a.localeCompare(b))));
const headersOf = {
  netlify: new Map(netlify.headers.map((/** @type {any} */ h) => [h.for.replace('*', ''), byKey(Object.entries(h.values))])),
  vercel: new Map(vercel.headers.map((/** @type {any} */ h) => [h.source.replace('(.*)', ''), byKey(h.headers.map((/** @type {any} */ x) => [x.key, x.value]))])),
};
for (const path of new Set([...headersOf.netlify.keys(), ...headersOf.vercel.keys()])) if (headersOf.netlify.get(path) !== headersOf.vercel.get(path)) fail('vercel.json', `headers for ${path} differ from netlify.toml`);
const moves = {
  netlify: netlify.redirects.filter((/** @type {any} */ r) => r.status === 301).map((/** @type {any} */ r) => `${r.from}/ > ${r.to}`).sort(),
  vercel: vercel.redirects.filter((/** @type {any} */ r) => r.permanent).map((/** @type {any} */ r) => `${r.source} > ${r.destination}`).sort(),
};
// Vercel adds the slash before it matches (trailingSlash), so its sources end in one.
if (JSON.stringify(moves.netlify) !== JSON.stringify(moves.vercel)) fail('vercel.json', `redirects differ from netlify.toml: ${moves.vercel.join(', ')} against ${moves.netlify.join(', ')}`);
if (netlify.build.command !== vercel.buildCommand || netlify.build.publish !== vercel.outputDirectory) fail('vercel.json', 'builds differently from netlify.toml');

if (problems.length) {
  console.error(problems.map((p) => `✗ ${p}`).join('\n'));
  console.error(`\n${problems.length} problem${problems.length === 1 ? '' : 's'}`);
  process.exit(1);
}
console.log(`Site checks pass: ${pages.length} pages, ${tokens.length} tokens, ${siteFiles.size} files.`);
