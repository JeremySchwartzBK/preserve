// The size check at other widths shows the live page with the copy's font substitutes (2026-11-28, Myrtle Village
// Green): a font the owner hasn't supplied yet is asked about in the Fonts step, and must not read as the page
// differing at another width. Here the "live" page draws its headline in one font and the copy in another.
// Usage: node test-resize-fonts.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { serve } from './gate.mjs';
import { resizeCheck } from './resize.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-rf-')), fonts = path.resolve('../platform/fonts');
const page = (font) => `<!doctype html><meta name="viewport" content="width=device-width"><style>@font-face{font-family:H;src:url(${font}) format('woff2')}
body{margin:0;background:#efe9e1}h1{font:400 120px/1.05 H;margin:40px}</style><h1>Myrtle Village Green, a community garden</h1>`;
fs.mkdirSync(path.join(dir, 'live')); fs.mkdirSync(path.join(dir, 'c'));
fs.copyFileSync(path.join(fonts, 'newsreader.woff2'), path.join(dir, 'live', 'real.woff2'));
fs.copyFileSync(path.join(fonts, 'inter.woff2'), path.join(dir, 'c', 'sub.woff2'));
fs.writeFileSync(path.join(dir, 'live', 'index.html'), page('real.woff2'));
for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(dir, 'c', l + '.html'), page('sub.woff2'));
const srv = await serve(dir), base = `http://127.0.0.1:${srv.address().port}`;
const run = async (fontSwaps) => (await resizeCheck(`${base}/live/index.html`, `${base}/c`, path.join(dir, 'out'), { widths: { desktop: [1024] }, fontSwaps })).desktop[0];
const without = await run({}), withSwap = await run({ [`${base}/live/real.woff2`]: path.join(fonts, 'inter.woff2') });
srv.close();
assert.ok(without.firstScreen.pct > 6, `the fonts differ, so without the swap the pages differ: ${without.firstScreen.pct}%`);
assert.ok(withSwap.firstScreen.pct < 1, `with the swap the live page draws the substitute: ${withSwap.firstScreen.pct}%`);
console.log('resize fonts: ok');
process.exit(0);
