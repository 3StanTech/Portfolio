// Exercise the actual command-line tools on disposable inputs. Never overwrite the published files.
import { execFile } from 'node:child_process';
import { copyFile, mkdir, mkdtemp, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { expect, test } from '@playwright/test';
import sharp from 'sharp';

const run = promisify(execFile);

test('the share card keeps letter spacing at a change of font', { tag: '@chromium' }, async () => {
  const dir = await mkdtemp(join(tmpdir(), 'share-card-'));
  try {
    await mkdir(join(dir, 'public'));
    await mkdir(join(dir, 'scripts'));
    await symlink(join(process.cwd(), 'node_modules'), join(dir, 'node_modules'), 'dir');
    await copyFile('scripts/gen-og-image.mjs', join(dir, 'scripts/gen-og-image.mjs'));
    await copyFile('public/logo.png', join(dir, 'public/logo.png'));
    // At 50px Geist Mono advances 30px. The next glyph should begin at 100 + 30 - 2.
    // Draw the same glyph by itself one row down as the reference.
    await writeFile(join(dir, 'public/og-image.svg'), `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">
      <text x="100" y="80" font-family="Geist Mono" font-weight="500" font-size="50" letter-spacing="-2" fill="none">I<tspan font-family="DM Serif Display" font-weight="400" fill="white">M</tspan></text>
      <text x="128" y="180" font-family="DM Serif Display" font-size="50" fill="white">M</text>
    </svg>`);
    await run(process.execPath, ['scripts/gen-og-image.mjs'], { cwd: dir });
    const image = sharp(join(dir, 'public/og-image.png'));
    const left = async (/** @type {number} */ top) => {
      const pixels = await image.clone().extract({ left: 0, top, width: 240, height: 90 }).extractChannel('alpha').raw().toBuffer();
      let x = 240;
      pixels.forEach((a, i) => { if (a > 127) x = Math.min(x, i % 240); });
      return x;
    };
    const single = await left(100);
    expect(single).toBeLessThan(240);
    expect(Math.abs(await left(0) - single), 'spacing across font runs').toBeLessThanOrEqual(1);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test('a stalled résumé print times out without publishing a PDF', { tag: '@chromium' }, async () => {
  test.setTimeout(55_000);
  const dir = await mkdtemp(join(tmpdir(), 'resume-test-'));
  // Stall the load event in a real browser. Release the request even if the deadline regresses.
  let reachedWait = false;
  const server = createServer((req, res) => {
    if (req.url === '/wait') reachedWait = true;
    const timer = setTimeout(() => res.end(), 36_000);
    res.on('close', () => clearTimeout(timer));
  });
  try {
    await new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(undefined)));
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('No local port');
    await mkdir(join(dir, 'resume'));
    await mkdir(join(dir, 'public'));
    await mkdir(join(dir, 'scripts'));
    await copyFile('scripts/gen-resume.mjs', join(dir, 'scripts/gen-resume.mjs'));
    await writeFile(join(dir, 'resume/resume.html'), `<img src="http://127.0.0.1:${address.port}/wait">`);
    await expect(run(process.execPath, ['scripts/gen-resume.mjs'], { cwd: dir, timeout: 45_000 })).rejects.toMatchObject({ code: 1, stderr: expect.stringContaining('Résumé generation timed out') });
    expect(reachedWait, 'Chrome reached the stalled image before the deadline').toBe(true);
    for (const folder of [dir, join(dir, 'public')]) expect((await readdir(folder)).filter((f) => f.endsWith('.pdf'))).toEqual([]);
  } finally {
    server.close();
    server.closeAllConnections();
    await rm(dir, { recursive: true, force: true });
  }
});
