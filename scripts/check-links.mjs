// Asks every outside address the built site links to, and the address the site gives as its own,
// whether it still answers. Runs weekly and when an address changes (.github/workflows/outside.yml),
// not on every change, because other people's servers have bad minutes. Usage: npm run build && npm run check:links
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'node-html-parser';

const dist = fileURLToPath(new URL('../dist', import.meta.url));
/** @type {Map<string, string>} */
const links = new Map();
/** @type {string[]} */
const problems = [];
const pages = readdirSync(dist, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.html'));
for (const file of pages) {
  const dom = parse(readFileSync(join(dist, file), 'utf8'));
  const home = dom.querySelector('link[rel=canonical]')?.getAttribute('href') ?? 'https://this-site.invalid/';
  for (const a of dom.querySelectorAll('a[href]')) {
    const to = new URL((a.getAttribute('href') ?? '').trim(), home);
    if (/^https?:$/.test(to.protocol) && to.origin !== new URL(home).origin) links.set(to.href, file);
  }
  // The site's own address, as search engines and share previews read it.
  if (file !== 'index.html') continue;
  for (const [what, name] of [['link[rel=canonical]', 'href'], ['meta[property="og:image"]', 'content']]) {
    const url = dom.querySelector(what)?.getAttribute(name);
    if (url) links.set(url, file); else problems.push(`the home page has no ${what}`);
  }
}
if (links.size < 3) problems.push(`found only ${links.size} addresses in ${pages.length} pages: is dist/ a full build?`);

/** Null when the address answers. Some sites turn robots away (401, 403, 429): they are up.
 *  @param {string} url */
async function trouble(url) {
  let last = '';
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt) await new Promise((done) => setTimeout(done, 5000));
    try {
      const { status } = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(20_000), headers: { 'user-agent': 'Mozilla/5.0 (link check)' } });
      // Facebook answers 400 to a robot, for a page that exists.
      if (status < 400 || [401, 403, 429].includes(status) || (status === 400 && new URL(url).hostname === 'www.facebook.com')) return null;
      last = `answers ${status}`;
    } catch (error) {
      last = error instanceof Error ? `does not answer (${error.cause instanceof Error ? error.cause.message : error.message})` : 'does not answer';
    }
  }
  return last;
}
const results = await Promise.all([...links].map(async ([url, file]) => ({ url, file, what: await trouble(url) })));
for (const { url, file, what } of results) if (what) problems.push(`${url} ${what} (linked from ${file})`);
if (problems.length) {
  console.error(problems.map((p) => `✗ ${p}`).join('\n'));
  process.exit(1);
}
console.log(`All ${results.length} outside links answer.`);
