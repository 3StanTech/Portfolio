// Serves dist/ the way the hosts do: compressed text, long caching for /_astro/, and 404.html for
// a missing path (`astro preview` does none of these). Usage: node tests/serve.mjs [port]
import { readFile, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const dist = fileURLToPath(new URL('../dist', import.meta.url)), port = Number(process.argv[2] ?? 4173);
/** @type {Record<string, string>} */
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.avif': 'image/avif', '.png': 'image/png', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ico': 'image/x-icon', '.pdf': 'application/pdf', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8', '.webmanifest': 'application/manifest+json' };
/** @type {Map<string, { made: number, type: string, zip: boolean, body: Buffer }>} */
const cache = new Map();
async function load(/** @type {string} */ path) {
  // Kept until the file changes: a server left running must serve the newest build.
  const { mtimeMs: made } = await stat(join(dist, path)), known = cache.get(path);
  if (known?.made === made) return known;
  const type = types[extname(path)] ?? 'application/octet-stream', raw = await readFile(join(dist, path));
  const zip = /text|javascript|svg|xml|json/.test(type), file = { made, type, zip, body: zip ? gzipSync(raw) : raw };
  cache.set(path, file);
  return file;
}
createServer(async (req, res) => {
  let path = normalize(decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname));
  if (path.endsWith('/')) path += 'index.html';
  let status = 200;
  const file = await load(path).catch(() => { status = 404; return load('/404.html'); });
  res.writeHead(status, {
    'content-type': file.type, 'content-length': file.body.length, ...(file.zip ? { 'content-encoding': 'gzip' } : {}),
    'cache-control': path.startsWith('/_astro/') ? 'public, max-age=31536000, immutable' : 'public, max-age=0, must-revalidate',
  });
  res.end(file.body);
}).listen(port, '127.0.0.1', () => console.log(`dist/ on http://127.0.0.1:${port}`));
