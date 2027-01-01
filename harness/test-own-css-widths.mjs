// Our stylesheet follows three more ways a site's look switches with the window (Kelly Agency, Webflow round 1,
// 2026-12-10): a condition written as a comparison in em (width < 68.75em), one on the window's shape
// (max-aspect-ratio), and a style attribute whose variable a media rule changes. None was seen, so at 1,024 wide the
// quote kept its wide-window text size and the hero its wide-window layout.
// Usage: node test-own-css-widths.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { ownCss } from './own-css.mjs';
import { launch, PROFILES } from './lib.mjs';

const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'pvocw-'));
fs.mkdirSync(path.join(stage, 'a'));
const page = `<!doctype html><html><head><style>body{margin:0;background:#fff;font:16px sans-serif}
:root{--fs:30px}@media (width < 68.75em){:root{--fs:18px}}
.shape{width:200px;height:50px;background:#c33}@media (max-aspect-ratio: 6 / 5){.shape{width:400px}}
.note{color:#000}@media (75em <= width){.note{color:#00f}}
.narrow{height:20px}@media (min-width:75em){.narrow{display:none!important}}</style></head><body>
<p class="q" style="margin:0;font-size:var(--fs)">Quote</p><div class="shape"></div><p class="note">Note</p>
<div class="narrow" style="display:grid;grid-template-columns:1fr 1fr"><i>1</i><i>2</i></div>
</body></html>`;
for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(stage, `${l}.html`), page);
const r = await ownCss(stage);
for (const [l, x] of Object.entries(r.layouts)) assert.ok(!x.error, `${l}: ${x.error}`);
const H = PROFILES.desktop.context.viewport.height, edge = Math.floor(1.2 * H);
const b = await launch();
const at = async (w) => { const p = await b.newPage({ viewport: { width: w, height: H } }); await p.goto('file://' + path.join(stage, 'desktop.html')); const v = await p.evaluate(() => [getComputedStyle(document.querySelector('.q')).fontSize, document.querySelector('.shape').offsetWidth, getComputedStyle(document.querySelector('.note')).color]); await p.close(); return v; };
assert.deepEqual(await at(1440), ['30px', 200, 'rgb(0, 0, 255)'], 'a wide window: the wide looks');
assert.deepEqual(await at(1150), ['30px', 200, 'rgb(0, 0, 0)'], 'under 75em the note is black');
assert.deepEqual(await at(edge + 10), ['18px', 200, 'rgb(0, 0, 0)'], 'under 68.75em the attribute follows its variable down');
assert.deepEqual(await at(edge - 10), ['18px', 400, 'rgb(0, 0, 0)'], 'and once the window is narrower than 6 to 5 the shape takes its other width');
// A part hidden "!important" in a wide window comes back the way its own style attribute draws it (Fiesta Factory).
const grid = async (dir) => { const out = []; for (const w of [1440, 1150]) { const p = await b.newPage({ viewport: { width: w, height: H } }); await p.goto('file://' + path.join(dir, 'desktop.html')); out.push(await p.evaluate(() => getComputedStyle(document.querySelector('.q ~ div[style*="grid"]')).display)); await p.close(); } return out; };
assert.deepEqual(await grid(stage), ['none', 'grid'], 'hidden wide, a grid again under 75em');
const off = fs.mkdtempSync(path.join(os.tmpdir(), 'pvocw-')); fs.mkdirSync(path.join(off, 'a'));
for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(off, `${l}.html`), page);
process.env.PRESERVE_OFF = 'ownStyleBack'; await ownCss(off); delete process.env.PRESERVE_OFF;
assert.deepEqual(await grid(off), ['none', 'block'], 'without the rule it comes back as a plain block');
await b.close();
console.log('own-css widths: ok');
process.exit(0);
