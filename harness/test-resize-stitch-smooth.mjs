// The whole-page picture used by the size check at other widths lands each screen where the page really is, also on a page
// that scrolls smoothly (Colorize, Nov 29 showcase re-run): it read the page's place before the scroll had finished, so
// screens were pasted over each other and a sign-up box showed up three times.
// Usage: node test-resize-stitch-smooth.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import sharp from 'sharp';
import { launch } from './lib.mjs';
import { stitchedShot } from './resize.mjs';

const colors = ['#e00000', '#00c000', '#0000e0', '#e0e000', '#00e0e0', '#e000e0'];
const html = `<!doctype html><style>html{scroll-behavior:smooth}body{margin:0}div{height:500px}</style>${colors.map((c) => `<div style="background:${c}"></div>`).join('')}`;
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 400, height: 700 } });
await page.setContent(html);
const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'pv-ss-')), 'full.png');
await stitchedShot(page, f);
await browser.close();
const { data, info } = await sharp(f).raw().toBuffer({ resolveWithObject: true });
const at = (y) => { const i = (y * info.width + 200) * info.channels; return '#' + [0, 1, 2].map((k) => data[i + k].toString(16).padStart(2, '0')).join(''); };
colors.forEach((c, i) => assert.equal(at(i * 500 + 250), c, `band ${i} is in its place`));
console.log('resize stitch smooth: ok');
process.exit(0);
