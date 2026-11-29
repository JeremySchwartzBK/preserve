// The check's whole-page picture of a copy is taken from the top of the page, as the live page's reference is: the
// scans before it left the page scrolled to its end, so a pinned header and a sticky panel were drawn at the bottom
// (Margaret Rajic, held at 18% different in every showcase re-run while the copy matched the live page).
// Usage: node test-check-full-top.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import sharp from 'sharp';
import { serve } from './gate.mjs';
import { check } from './check.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-cft-'));
fs.writeFileSync(path.join(dir, 'index.html'), `<!doctype html><meta name="viewport" content="width=device-width"><style>body{margin:0;background:#fff}
header{position:fixed;top:0;left:0;right:0;height:60px;background:#d00000;z-index:5}
.wrap{display:flex}.side{width:30%}.panel{position:sticky;top:0;height:500px;background:#006000}.main{width:70%;height:5000px;background:#ffffff}</style>
<header></header><div class="wrap"><div class="side"><div class="panel"></div></div><div class="main"></div></div>`);
const srv = await serve(dir);
const prefix = path.join(dir, 'shot');
await check(`http://127.0.0.1:${srv.address().port}/index.html`, 'desktop', { shotPrefix: prefix, isCopy: false });
srv.close();
const f = `${prefix}-full-desktop.png`;
const { data, info } = await sharp(f).raw().toBuffer({ resolveWithObject: true });
const at = (x, y) => { const i = (y * info.width + x) * info.channels; return [0, 1, 2].map((k) => data[i + k]); };
const near = (c, t) => c.every((v, k) => Math.abs(v - t[k]) < 30);
assert.ok(near(at(info.width / 2, 20), [208, 0, 0]), `the pinned header is at the top: ${at(info.width / 2, 20)}`);
assert.ok(near(at(Math.round(info.width * 0.1), 300), [0, 96, 0]), `the sticky panel is at the top: ${at(Math.round(info.width * 0.1), 300)}`);
assert.ok(!near(at(Math.round(info.width * 0.1), info.height - 100), [0, 96, 0]), 'and not at the bottom');
console.log('check full page from the top: ok');
process.exit(0);
