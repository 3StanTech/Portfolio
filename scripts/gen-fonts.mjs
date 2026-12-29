// Cuts the two first-screen fonts down to the characters the site's English copy uses.
//
// Usage: npm run fonts (after updating a @fontsource package or CHARS below)
// Writes src/assets/fonts/*.woff2, which src/styles/fonts.css serves ahead of the full Fontsource
// files. A character outside CHARS still renders: the browser then fetches the full file.
// The output is the same on every machine, and CI fails if the committed files are out of date.
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import subsetFont from 'subset-font';

// Keep in step with the unicode-range in src/styles/fonts.css.
const ranges = [[0x20, 0x7e], [0xb7, 0xb7], [0xc9, 0xc9], [0xe9, 0xe9], [0x2013, 0x2014], [0x2018, 0x2019], [0x201c, 0x201d], [0x2026, 0x2026]];
const CHARS = ranges.flatMap(([from, to]) => Array.from({ length: to - from + 1 }, (_, i) => String.fromCodePoint(from + i))).join('');

const FONTS = {
  'geist-basic.woff2': '@fontsource-variable/geist/files/geist-latin-wght-normal.woff2',
  'dm-serif-display-italic-basic.woff2': '@fontsource/dm-serif-display/files/dm-serif-display-latin-400-italic.woff2',
};

const require = createRequire(import.meta.url);
for (const [name, source] of Object.entries(FONTS)) {
  const full = readFileSync(require.resolve(source));
  const cut = await subsetFont(full, CHARS, { targetFormat: 'woff2', noHinting: true });
  writeFileSync(fileURLToPath(new URL(`../src/assets/fonts/${name}`, import.meta.url)), cut);
  console.log(`[fonts] ${name}: ${full.length} to ${cut.length} bytes`);
}
