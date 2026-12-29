// Asks every outside address the built site links to, and the address the site gives as its own,
// whether it still answers. Runs weekly and when an address changes (.github/workflows/outside.yml),
// not on every change, because other people's servers have bad minutes. Usage: npm run build && npm run check:links
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dist = fileURLToPath(new URL('../dist', import.meta.url));
/** @type {Map<string, string>} */
const links = new Map();
for (const file of readdirSync(dist, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.html'))) {
  for (const [, url] of readFileSync(join(dist, file), 'utf8').matchAll(/<a\s[^>]*href="(https:[^"]+)"/g)) links.set(url.replaceAll('&amp;', '&'), file);
}

// The site's own address, as search engines and share previews read it.
const home = readFileSync(join(dist, 'index.html'), 'utf8');
for (const [, url] of home.matchAll(/(?:rel="canonical" href|property="og:image" content)="([^"]+)"/g)) links.set(url, 'index.html');

/** Null when the address answers. Some sites turn robots away (401, 403, 429): they are up.
 *  @param {string} url */
async function trouble(url) {
  let last = '';
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt) await new Promise((done) => setTimeout(done, 5000));
    try {
      const { status } = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(20_000), headers: { 'user-agent': 'Mozilla/5.0 (link check)' } });
      if (status < 400 || [400, 401, 403, 429].includes(status)) return null;
      last = `answers ${status}`;
    } catch (error) {
      last = error instanceof Error ? `does not answer (${error.cause instanceof Error ? error.cause.message : error.message})` : 'does not answer';
    }
  }
  return last;
}
const results = await Promise.all([...links].map(async ([url, file]) => ({ url, file, what: await trouble(url) })));
const broken = results.filter((r) => r.what);
for (const { url, file, what } of broken) console.error(`✗ ${url} ${what} (linked from ${file})`);
if (broken.length) process.exit(1);
console.log(`All ${results.length} outside links answer.`);
