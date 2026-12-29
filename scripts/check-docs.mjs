// Checks that DESIGN.md and PRODUCT.md still describe the code: every file, class, token, script,
// attribute and function they name exists, every colour and size they quote is the one in the
// styles, and PRODUCT.md lists the projects on the site. Files named in code comments must exist too.
// Usage: npm run check:docs
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (/** @type {string} */ path) => readFileSync(join(root, path), 'utf8');
// What Git holds or would hold: a file only one machine has does not count.
const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { cwd: root, encoding: 'utf8' }).split('\n').filter(Boolean);
const exists = (/** @type {string} */ path) => files.some((f) => f === path || f.startsWith(path.replace(/\/?$/, '/')));
const code = files.filter((f) => /^(src|scripts)\/.*\.(astro|js|mjs|ts|css|md)$/.test(f) && f !== 'scripts/check-docs.mjs').map(read).join('\n');
const css = files.filter((f) => /^src\/.*\.css$/.test(f)).map(read).join('\n'), tokens = read('src/styles/tokens.css');
const { scripts: npm, dependencies } = JSON.parse(read('package.json'));
const tight = (/** @type {string} */ value) => value.replace(/\s+/g, '').replace(/(?<!\d)0\./g, '.').toLowerCase();
const cssTight = tight(css);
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

/** @type {string[]} */
const problems = [];
for (const doc of ['DESIGN.md', 'PRODUCT.md']) {
  const lines = read(doc).split('\n');
  const fail = (/** @type {number} */ i, /** @type {string} */ what) => problems.push(`${doc}:${i + 1}: ${what}`);
  let block = '';
  lines.forEach((line, i) => {
    // Front matter colours.
    block = /^\w+:/.test(line) ? line.split(':')[0] : /^---$/.test(line) && i ? 'body' : block;
    const entry = block === 'colors' && line.match(/^ {2}([\w-]+): "(.+)"$/);
    if (entry && colour(entry[2]) !== colour(token(entry[1]) ?? '')) fail(i, `--${entry[1]} is ${token(entry[1]) ?? 'not a token'}, not ${entry[2]}`);

    for (const [, name, hex] of line.matchAll(/`--([\w-]+)`[^`|]{0,3}`(#[0-9a-f]+)`/gi)) if (colour(token(name) ?? '') !== colour(hex)) fail(i, `--${name} is ${token(name)}, not ${hex}`);
    for (const [size] of line.matchAll(/clamp\([^()]*(?:\([^()]*\)[^()]*)*\)/g)) if (!cssTight.includes(tight(size))) fail(i, `${size} is in no stylesheet`);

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

// Counts go stale first: a number of tiles, builds or captures must be today's number of projects.
const projects = files.filter((f) => /^src\/content\/projects\/.*\.md$/.test(f));
const words = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const comments = files.filter((f) => /^(src|scripts|tests)\/.*\.(astro|m?js|ts|css)$/.test(f) && !f.startsWith('src/vendor/'));
for (const file of ['DESIGN.md', 'PRODUCT.md', ...comments]) {
  read(file).split('\n').forEach((line, i) => {
    for (const [phrase, count] of line.matchAll(/\b(\d+|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve) (?:glass )?(?:tiles|builds|captures|projects)\b/gi)) {
      if ((words.indexOf(count.toLowerCase()) > 0 ? words.indexOf(count.toLowerCase()) : Number(count)) !== projects.length) problems.push(`${file}:${i + 1}: says "${phrase}"; there are ${projects.length} (better: no number)`);
    }
    if (file.endsWith('.md') || !/^\s*(\/\/|\/?\*|<!--)|\/\*|\s\/\/ /.test(line)) return;
    for (const [name] of line.replace(/https?:\S+|[\w./*-]*\*[\w./*-]*/g, '').matchAll(/(?<![\w/.-])[\w-]+\.(?:astro|js|mjs|css|toml)\b/g)) if (name !== 'html.js' /* the class */ && !dependencies[name] && !files.some((f) => basename(f) === name)) problems.push(`${file}:${i + 1}: names ${name}, which does not exist`);
  });
}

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
