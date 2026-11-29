// The size check at other widths leaves out section backgrounds Squarespace draws with an effect, on both sides, keeping
// their space: live draws them with its own script, which left Frankly Good Coffee's hero short at 1024 wide (an orange
// band under the picture), while the copy draws its own stand-in (Nov 29 showcase re-run).
// Usage: node test-resize-fx-background.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { serve } from './gate.mjs';
import { resizeCheck } from './resize.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-rfx-'));
const page = (inner, visible) => `<!doctype html><meta name="viewport" content="width=device-width"><style>body{margin:0;background:#fff;font:20px sans-serif}
section{position:relative;height:700px;background:#d9563a}.section-background{position:absolute;inset:0}
.text{position:relative;padding:200px 40px;color:#fff;font-size:40px}</style>
<section data-section-id="hero"><div class="section-background"><div class="section-background-content" data-controller="BackgroundImageFXParallax">${inner}</div></div><div class="text">Make your mornings</div></section>
<section data-section-id="b" style="background:#48f;height:400px"></section>`;
fs.mkdirSync(path.join(dir, 'live')); fs.mkdirSync(path.join(dir, 'c'));
// Live: the effect's drawing covers only the top of the hero. Copy: its stand-in picture fills it (and says it's visible).
fs.writeFileSync(path.join(dir, 'live', 'index.html'), page('<canvas style="display:block;width:100%;height:300px;background:#3a6"></canvas>'));
for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(dir, 'c', l + '.html'), page('<div style="width:100%;height:700px;background:#3a6;visibility:visible"></div>'));
const srv = await serve(dir), base = `http://127.0.0.1:${srv.address().port}`;
const r = (await resizeCheck(`${base}/live/index.html`, `${base}/c`, path.join(dir, 'out'), { widths: { desktop: [1024] } })).desktop[0];
srv.close();
assert.ok(r.firstScreen.pct < 3, `the effect backgrounds are left out, so the first screens read as the same: ${JSON.stringify(r.firstScreen)}`);
console.log('resize fx background: ok');
process.exit(0);
