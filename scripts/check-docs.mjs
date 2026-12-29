// Checks that DESIGN.md and PRODUCT.md still describe the code: every file, class, token, script,
// attribute and function they name exists, every colour is its token's, every documented size is the
// one in the rule it describes, and PRODUCT.md lists the projects on the site. Files named in code
// comments must exist too. It cannot tell whether a sentence is true: read those when code changes.
// Usage: npm run check:docs
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (/** @type {string} */ path) => readFileSync(join(root, path), 'utf8');
// What Git holds or would hold: a file only one machine has does not count.
const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { cwd: root, encoding: 'utf8', timeout: 10_000 }).split('\n').filter(Boolean);
const exists = (/** @type {string} */ path) => files.some((f) => f === path || f.startsWith(path.replace(/\/?$/, '/')));
const code = files.filter((f) => /^(src|scripts)\/.*\.(astro|js|mjs|ts|css|md)$/.test(f) && f !== 'scripts/check-docs.mjs').map((f) => read(f).replace(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->|(?<=^|\s)\/\/ .*$/gm, '')).join('\n'); // a name in a comment is not a use
const css = files.filter((f) => /^src\/styles\/.*\.css$/.test(f)).map(read).join('\n').replace(/\/\*[\s\S]*?\*\//g, ''), tokens = read('src/styles/tokens.css');
const { scripts: npm, dependencies } = JSON.parse(read('package.json'));
const tight = (/** @type {string} */ value) => value.replace(/\s+/g, '').replace(/(?<!\d)0\./g, '.').toLowerCase();
const has = (/** @type {string} */ name) => new RegExp(`(?<![\\w-])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w-])`).test(code);

/** A token's value with var() and color-mix() to transparent worked out, as DESIGN.md writes it.
 *  @param {string} name @returns {string | undefined} */
function token(name) {
  const value = tokens.match(new RegExp(`(?<![\\w-])--${name}:\\s*([^;]+);`))?.[1].trim();
  const same = value?.match(/^var\(--([\w-]+)\)$/); if (same) return token(same[1]);
  const mix = value?.match(/^color-mix\(in srgb, var\(--([\w-]+)\) (\d+)%, transparent\)$/);
  if (!mix) return value;
  const hex = token(mix[1])?.slice(1).match(/../g)?.map((pair) => parseInt(pair, 16));
  return `rgb(${hex?.join(' ')} / ${Number(mix[2]) / 100})`;
}
const colour = (/** @type {string} */ value) => tight(value).replace(/^#(.)(.)(.)$/, '#$1$1$2$2$3$3').replace(/\/(\.\d)0?\)$/, '/$1)');

// ---------- The rules, as they apply on a wide screen (nothing inside an @ block) ----------
/** @type {{ selectors: string[], body: string }[]} */
const rules = [];
for (let at = 0, rest = css; (at = rest.search(/[{;]/)) >= 0;) {
  if (rest[at] === ';') { rest = rest.slice(at + 1); continue; }
  let depth = 1, end = at + 1;
  while (depth && end < rest.length) { depth += { '{': 1, '}': -1 }[rest[end]] ?? 0; end++; }
  const head = rest.slice(0, at).trim();
  if (!head.startsWith('@')) rules.push({ selectors: head.split(/,(?![^(]*\))/).map((x) => x.trim().replace(/\s+/g, ' ')), body: rest.slice(at + 1, end - 1) });
  rest = rest.slice(end);
}
/** What a selector's own rules say about a property, `font` taken apart. The last one wins.
 *  @param {string} selector @param {string} property @returns {string | undefined} */
function styled(selector, property) {
  let found;
  for (const { selectors, body } of rules) {
    if (!selectors.includes(selector)) continue;
    for (const [, name, value] of body.matchAll(/(?:^|;)\s*([\w-]+)\s*:\s*([^;]+)/g)) {
      if (name === property) found = value.trim();
      const font = name === 'font' && value.trim().match(/^(\d+) (?:(italic) )?(clamp\(.+?\)|[\d.]+\w+)\/([\d.]+) (.+)$/);
      if (font) found = { 'font-weight': font[1], 'font-style': font[2], 'font-size': font[3], 'line-height': font[4], 'font-family': font[5] }[property] ?? found;
    }
  }
  const alias = found?.match(/^var\(--([\w-]+)\)$/);
  return alias ? token(alias[1]) : found;
}
/** Where DESIGN.md's front matter gives a size, the rule it speaks of. */
const type = { fontFamily: 'font-family', fontSize: 'font-size', fontWeight: 'font-weight', fontStyle: 'font-style', lineHeight: 'line-height', letterSpacing: 'letter-spacing', textTransform: 'text-transform' };
/** @type {Record<string, [string, string]>} */
const owners = {
  'spacing.gutter': [':root', '--gutter'], 'spacing.maxw': [':root', '--maxw'],
  'components.button-glass.minHeight': ['.btn', 'min-height'], 'components.button-glass.padding': ['.btn', 'padding'],
  'components.page-head.padding': ['.p-head', 'padding'], 'components.page-head.titleSize': ['.p-head .h1', 'font-size'],
  'components.tile.padding': ['.tile', 'padding'], 'components.bento.gap': ['.bento', 'gap'],
  'components.closer.padding': ['.closer', 'padding'], 'components.closer.titleSize': ['.closer .h2', 'font-size'],
};
for (const [name, selector] of Object.entries({ display: '.h1', headline: '.h2', section: '.sec-h', lead: '.lead', body: 'body', label: '.mono', accent: '.accent' })) {
  for (const [key, property] of Object.entries(type)) owners[`typography.${name}.${key}`] = [selector, property];
}
const inherited = { 'font-family': 'var(--f-body)', 'font-weight': '400' };
const plain = (/** @type {string} */ value) => tight(value).replace(/['"]/g, '').replace(/(^|[^\d.])-0?\./g, '$1-.');

/** @type {string[]} */
const problems = [];
const compared = new Set();
for (const doc of ['DESIGN.md', 'PRODUCT.md']) {
  const lines = read(doc).split('\n');
  const fail = (/** @type {number} */ i, /** @type {string} */ what) => problems.push(`${doc}:${i + 1}: ${what}`);
  /** The keys that lead to this line of the front matter; null in the text below it. @type {string[] | null} */
  let path = lines[0] === '---' ? [] : null, heading = '';
  lines.forEach((line, i) => {
    if (path && i && line === '---') path = null;
    const entry = path && i ? line.match(/^( *)([\w-]+):\s*(?:"(.*)"|'(.*)'|(.*?))\s*$/) : null;
    if (path && i && line.trim() && !entry) fail(i, 'is front matter this check cannot read');
    if (path && entry) {
      path = [...path.slice(0, entry[1].length / 2), entry[2]];
      const said = entry[3] ?? entry[4] ?? entry[5], key = path.join('.');
      if (said && path[0] === 'colors' && colour(said) !== colour(token(entry[2]) ?? '')) fail(i, `--${entry[2]} is ${token(entry[2]) ?? 'not a token'}, not ${said}`);
      if (entry[3] === '' || entry[4] === '') fail(i, `${key} is empty`);
      const ink = said?.match(/^\{colors\.([\w-]+)\}$/), named = /^typography\.(\w+)\.textColor$/.exec(key);
      if (ink && !token(ink[1])) fail(i, `${key} names --${ink[1]}, which is not a token`);
      if (ink && named) { const real = styled(owners[`typography.${named[1]}.fontSize`][0], 'color'); if (colour(real ?? '') !== colour(token(ink[1]) ?? '')) fail(i, `${key} is ${real}, not --${ink[1]}`); }
      const owner = said && owners[key];
      if (owner) {
        const real = owner[1].startsWith('--') ? token(owner[1].slice(2)) : styled(...owner) ?? inherited[owner[1]];
        const value = real?.replace(/^var\(--([\w-]+)\)$/, (_, name) => token(name) ?? '');
        compared.add(key);
        // "24px (16px under 860px)": the first value is the wide screen's.
        if (!value || (plain(said) !== plain(value) && plain(said.replace(/ \(.*$/, '')) !== plain(value))) fail(i, `${key} is ${value ?? 'set nowhere'} (${owner.join(' ')}), not ${said}`);
      } else if (said && /^typography\./.test(key) && !/textColor$/.test(key)) fail(i, `${key} has no rule to compare with: add it to owners`);
    }
    if (/^#/.test(line)) heading = line;

    for (const [, name, hex] of line.matchAll(/`--([\w-]+)`[^`|]{0,3}`(#[0-9a-f]+)`/gi)) if (colour(token(name) ?? '') !== colour(hex)) fail(i, `--${name} is ${token(name)}, not ${hex}`);
    // A size in the text belongs to a class named on the line or in the heading above it.
    const about = [...(path ? '' : `${heading} ${line}`).matchAll(/`(\.[\w-]+)[^`]*`/g)].map((m) => m[1]);
    for (const [size] of line.matchAll(/clamp\([^()]*(?:\([^()]*\)[^()]*)*\)/g)) {
      const at = path ? rules : rules.filter(({ selectors }) => about.some((name) => selectors.includes(name)));
      if (!at.some(({ body }) => tight(body).includes(tight(size)))) fail(i, `${size} is not in the rule for ${about.join(', ') || 'anything'}`);
    }
    // The type table: | `.class` | size, weight, spacing | use |
    const row = path ? null : line.match(/^\| `(\.[\w-]+)` \| (.+?) \| /);
    if (row) for (const part of row[2].split(/, (?![^(]*\))/)) {
      const property = /^(clamp|[\d.]+px)/.test(part) ? 'font-size' : /^\d{3}$/.test(part) ? 'font-weight' : /em$/.test(part) ? 'letter-spacing' : null, real = property && styled(row[1], property);
      if (property && plain(real ?? '') !== plain(part.split(' ').length > 1 && property === 'font-size' && !part.startsWith('clamp') ? part.split(' ')[0] : part)) fail(i, `${row[1]} has ${property} ${real}, not ${part}`);
    }

    const quoted = [...line.matchAll(/`([^`]+)`/g)].map((m) => m[1]).concat(/^ +class: "/.test(line) ? [line.replace(/^ +class: "|"$/g, '').replace(/\s\(.*$/, '')] : []);
    for (const term of quoted) {
      const command = term.match(/^npm run ([\w:-]+)/);
      if (command) { if (!npm[command[1]]) fail(i, `there is no "npm run ${command[1]}"`); continue; }
      for (const [name] of term.matchAll(/(?<![\w-])--[a-z][\w-]*\*?/g)) {
        if (name.endsWith('*') ? !css.includes(name.slice(0, -1)) : !new RegExp(`${name}(?![\\w-])`).test(code)) fail(i, `${name} is not in the styles`);
      }
      const path = term.match(/^[\w./[\]-]+\.(astro|m?js|ts|css|svg|toml|json|md|txt|pdf|png)$/);
      if (path) { if (!exists(term) && !files.some((f) => basename(f) === term || f.endsWith(`/${term}`))) fail(i, `${term} does not exist`); continue; }
      if (/^src\/|^public\/|^scripts\//.test(term) && !exists(term)) fail(i, `${term} does not exist`);
      if (!/[\\{}]|^https?:/.test(term)) for (const [, name] of term.matchAll(/(?:^|[\s>+~(:,])(?:[a-z]+)?\.([a-z][\w-]*)(?=[\s.:[>),]|$)/g)) if (!has(name)) fail(i, `.${name} is in no component or stylesheet`);
      for (const [name] of term.matchAll(/data-[a-z][\w-]*/g)) if (!has(name) && !has(name.replace(/^data-/, '').replace(/-(\w)/g, (_, c) => c.toUpperCase()))) fail(i, `${name} is not used`);
      const call = term.match(/^([a-z]\w+)\(\)$/); if (call && !has(call[1])) fail(i, `${call[1]}() does not exist`);
    }
  });
}

// Counts go stale first: a number of all the tiles, builds or captures must be today's number of
// projects. A number of some of them ("only two", "the first three", "show four") is not a total.
const projects = files.filter((f) => /^src\/content\/projects\/.*\.md$/.test(f));
const words = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];
const some = /\b(only|just|not|no|than|first|last|next|other|another|at least|at most|up to|every|each|per|between|show|compare|open|pick|these|those|not the)\s+$/i;
const total = new RegExp(`\\b(\\d+|${words.slice(2).join('|')}) (?:[a-z]+ )?(?:tiles|builds|captures|projects)\\b`, 'gi');
const comments = files.filter((f) => /^(src|scripts|tests)\/.*\.(astro|m?js|ts|css)$/.test(f) && !f.startsWith('src/vendor/'));
for (const file of ['DESIGN.md', 'PRODUCT.md', ...comments]) {
  read(file).split('\n').forEach((line, i) => {
    for (const { 0: phrase, 1: count, index } of line.matchAll(total)) {
      if (some.test(line.slice(0, index))) continue;
      if ((words.indexOf(count.toLowerCase()) > 0 ? words.indexOf(count.toLowerCase()) : Number(count)) !== projects.length) problems.push(`${file}:${i + 1}: says "${phrase}"; there are ${projects.length} (better: no number)`);
    }
    if (file.endsWith('.md') || !/^\s*(\/\/|\/?\*|<!--)|\/\*|\s\/\/ /.test(line)) return;
    for (const [name] of line.replace(/https?:\S+|[\w./*-]*\*[\w./*-]*/g, '').matchAll(/(?<![\w/.-])[\w-]+\.(?:astro|js|mjs|css|toml)\b/g)) if (name !== 'html.js' /* the class */ && !dependencies[name] && !files.some((f) => basename(f) === name)) problems.push(`${file}:${i + 1}: names ${name}, which does not exist`);
  });
}

for (const key of Object.keys(owners)) if (!compared.has(key) && !key.startsWith('typography.')) problems.push(`DESIGN.md: no longer says ${key}, which this check compares`);

const product = read('PRODUCT.md');
for (const file of projects) {
  const title = read(file).match(/^title: "?(.+?)"?$/m)?.[1] ?? '';
  // The doc may shorten a name to its first two words ("Pearl Anniversary").
  if (!product.includes(title.split(/:|\s/).slice(0, 2).join(' ').trim())) problems.push(`PRODUCT.md: does not mention "${title}"`);
}

if (problems.length) {
  console.error(problems.map((p) => `✗ ${p}`).join('\n'));
  console.error(`\n${problems.length} line${problems.length === 1 ? '' : 's'} to fix`);
  process.exit(1);
}
console.log('The docs match the code.');
