// Prints resume/resume.html to a one-page US Letter PDF with headless Chrome.
//
// Usage: npm run resume
// Writes Tristan_Dolfo_Resume.pdf at the repo root and copies the same bytes to
// public/Tristan_Dolfo_Resume.pdf (the file the site links to).
//
// Runs locally by hand when the résumé changes; it is not part of the site build.
// Set CHROME to use a different Chrome or Chromium binary.
// Fails if a font family is missing, if the page requests anything outside file:,
// or if the PDF is not exactly one page.

import { spawn } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const source = pathToFileURL(join(root, 'resume', 'resume.html')).href;
const out = join(root, 'Tristan_Dolfo_Resume.pdf');
const publicCopy = join(root, 'public', 'Tristan_Dolfo_Resume.pdf');
const chrome = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const families = [
  ['Geist', '400 10px "Geist"'],
  ['Geist Mono', '400 10px "Geist Mono"'],
  ['DM Serif Display', 'italic 400 10px "DM Serif Display"'],
];

const profile = mkdtempSync(join(tmpdir(), 'resume-chrome-'));
const browser = spawn(
  chrome,
  [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    `--user-data-dir=${profile}`,
    '--remote-debugging-port=0',
    'about:blank',
  ],
  { stdio: 'ignore' },
);

const controller = new AbortController();
const { signal } = controller;
/** @type {WebSocket | undefined} */
let ws;
const deadline = setTimeout(() => controller.abort(new Error(ws
  ? 'Résumé generation timed out after 30s'
  : 'Chrome did not expose a DevTools page within 30s')), 30_000);
/** @type {Promise<void>} */
const exited = new Promise(resolve => {
  browser.once('error', (/** @type {NodeJS.ErrnoException} */ err) => {
    controller.abort(new Error(`Chrome failed at ${chrome}; set CHROME (${err.code || err.message})`));
    if (!browser.pid) resolve();
  });
  browser.once('exit', () => {
    controller.abort(new Error('Chrome exited during printing'));
    resolve();
  });
});
const pending = new Map();
const aborted = new Promise((_, reject) => {
  signal.addEventListener('abort', () => {
    for (const command of pending.values()) command.rej(signal.reason);
    pending.clear();
    reject(signal.reason);
  }, { once: true });
});

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function pageSocketUrl() {
  // Chrome binds a free port and records it in this run's private profile.
  // The complete first line and the page can arrive separately. Both share the print deadline.
  const file = join(profile, 'DevToolsActivePort');
  let port;
  for (;;) {
    signal.throwIfAborted();
    if (!port) {
      try { port = readFileSync(file, 'utf8').match(/^(\d+)\r?\n/)?.[1]; }
      catch (err) { if (!(err instanceof Error && 'code' in err && err.code === 'ENOENT')) throw err; }
    }
    if (port) {
      try {
        const list = await (await fetch(`http://127.0.0.1:${port}/json`, { signal })).json();
        const page = list.find((t) => t.type === 'page');
        if (page?.webSocketDebuggerUrl) return page.webSocketDebuggerUrl;
      } catch {
        signal.throwIfAborted();
      }
    }
    await sleep(100);
  }
}

async function run() {
  const url = await pageSocketUrl();
  signal.throwIfAborted();
  const socket = new WebSocket(url);
  ws = socket;
  socket.onclose = () => controller.abort(new Error('DevTools socket closed prematurely'));
  await new Promise((res, rej) => {
    socket.onopen = res;
    socket.onerror = () => rej(new Error('DevTools socket failed'));
  });

  let id = 0;
  const requests = [];
  let onLoad = () => {};
  /** @type {Promise<void>} */
  const loaded = new Promise((r) => (onLoad = r));
  socket.onmessage = ({ data }) => {
    const msg = JSON.parse(data);
    if (msg.id && pending.has(msg.id)) {
      const { res, rej } = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? rej(new Error(msg.error.message)) : res(msg.result);
    } else if (msg.method === 'Network.requestWillBeSent') {
      requests.push(msg.params.request.url);
    } else if (msg.method === 'Page.loadEventFired') {
      onLoad();
    }
  };
  const send = (method, params = {}) =>
    new Promise((res, rej) => {
      signal.throwIfAborted();
      const n = ++id;
      pending.set(n, { res, rej });
      socket.send(JSON.stringify({ id: n, method, params }));
    });

  await send('Page.enable');
  await send('Network.enable');
  await send('Page.navigate', { url: source });
  await loaded;
  await send('Runtime.evaluate', { expression: 'document.fonts.ready.then(() => true)', awaitPromise: true });

  for (const [name, spec] of families) {
    const { result } = await send('Runtime.evaluate', {
      expression: `document.fonts.check(${JSON.stringify(spec)}) && [...document.fonts].some(f => f.family.replace(/["']/g, '') === ${JSON.stringify(name)} && f.status === 'loaded')`,
      returnByValue: true,
    });
    if (result.value !== true) throw new Error(`Font not loaded: ${name}`);
  }

  const remote = requests.filter((u) => !u.startsWith('file:') && u !== 'about:blank');
  if (remote.length) throw new Error(`Non-file request made: ${remote.join(', ')}`);

  const { data } = await send('Page.printToPDF', {
    preferCSSPageSize: true,
    printBackground: true,
    displayHeaderFooter: false,
  });
  const pdf = Buffer.from(data, 'base64');

  const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page(?![s\w])/g) || []).length;
  console.log(`Pages: ${pages}`);
  if (pages !== 1) throw new Error(`Expected 1 page, got ${pages}`);

  signal.throwIfAborted();
  writeFileSync(out, pdf);
  copyFileSync(out, publicCopy);
  console.log(`Wrote ${out} (${pdf.length} bytes) and copied to ${publicCopy}`);
}

try {
  await Promise.race([run(), aborted]);
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
} finally {
  clearTimeout(deadline);
  controller.abort();
  ws?.close();
  const force = setTimeout(() => browser.kill('SIGKILL'), 2000);
  browser.kill();
  /** @type {NodeJS.Timeout | undefined} */
  let limit;
  const closed = await Promise.race([exited.then(() => true), new Promise(resolve => { limit = setTimeout(resolve, 5000, false); })]);
  clearTimeout(limit);
  clearTimeout(force);
  if (closed) rmSync(profile, { recursive: true, force: true, maxRetries: 2 });
  else { console.error(`Chrome did not close; its files stay in ${profile}`); process.exit(1); }
}
