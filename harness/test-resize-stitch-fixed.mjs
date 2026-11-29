// The stitched whole-page picture draws what is pinned to the window (the header) once, at the top, as on the page
// itself, not again at the top of every screen (resize.mjs stitchedShot; We Are Sunnie's header, which hides on the
// way down and comes back on the way up, was in some screens and not others after a resize, Nov 29 showcase re-run).
// Usage: node test-resize-stitch-fixed.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import sharp from 'sharp';
import { chromium } from 'playwright';
import { stitchedShot } from './resize.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-sf-'));
const b = await chromium.launch({ executablePath: process.env.PRESERVE_CHROMIUM || undefined });
const page = await b.newPage({ viewport: { width: 400, height: 600 } });
await page.setContent(`<style>body{margin:0;height:3000px;background:#ddd}header{position:fixed;top:0;left:0;right:0;height:50px;background:#f00}</style><header></header>`);
const file = path.join(dir, 'full.png');
await stitchedShot(page, file);
const { data, info } = await sharp(file).raw().toBuffer({ resolveWithObject: true });
const redRows = [];
for (let y = 0; y < info.height; y++) { const i = (y * info.width + 200) * info.channels; if (data[i] > 200 && data[i + 1] < 60) redRows.push(y); }
assert.ok(redRows.length > 0 && redRows[0] === 0, 'the header is drawn at the top');
assert.ok(redRows.every((y) => y < 60), `and nowhere else (red at rows ${redRows.filter((y) => y >= 60).slice(0, 3)})`);
assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('header')).visibility), 'visible', 'and is shown again after');
await b.close();
console.log('resize stitch fixed: ok');
