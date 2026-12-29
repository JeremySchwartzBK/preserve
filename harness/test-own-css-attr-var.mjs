// An icon drawn with a variable in a presentation attribute (stroke-width="var(--icon-stroke-width)", Shopify's
// Horizon theme): the variable is declared in the site's stylesheet, which the copy does not keep, so our stylesheet
// step writes the attribute with the value it has on that element. Arrow icons came out with a thinner line in the
// copy (Cranks and Coffee, Vanna, Shopify round 4, 2026-12-22).
// And a fold-out row the browser itself opens (<details>), inside a shut menu where none of our presses reach it, looks
// open once it is: its arrow turns and its words go bold (Guests on Earth, MTR Studio, 2026-12-28; foldsOpen). Usage: node test-own-css-attr-var.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { ownCss } from './own-css.mjs';
import { launch } from './lib.mjs';

const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'pvoav-'));
fs.mkdirSync(path.join(stage, 'a'));
const page = `<!doctype html><html><head><style>body{margin:0;background:#fff}:root{--icon-stroke-width:1.5px}.thick{--icon-stroke-width:3px}
svg{width:40px;height:40px;color:#000}
.menu{display:none}.menu.on{display:block}summary{list-style:none;display:flex}summary::after{content:'v'}details[open]>summary{font-weight:700}details[open]>summary::after{transform:rotate(180deg)}.in{opacity:0;padding:9px}details[open]>.in{opacity:1}</style></head><body>
<svg id="a" viewBox="0 0 20 20" fill="none"><path d="M7 3l7 7-7 7" stroke="currentColor" stroke-width="var(--icon-stroke-width)"></path></svg>
<span class="thick"><svg id="b" viewBox="0 0 20 20" fill="none"><path d="M7 3l7 7-7 7" stroke="currentColor" stroke-width="var(--icon-stroke-width)"></path></svg></span>
<div class="menu" id="m"><details id="d"><summary>Learn</summary><div class="in">Our mission</div></details><details id="e"><summary>Scent</summary><div class="in">Cedar</div></details></div>
</body></html>`;
for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(stage, `${l}.html`), page);
process.env.PRESERVE_PLATFORM ||= 'any';
const r = await ownCss(stage);
for (const [l, x] of Object.entries(r.layouts)) assert.ok(!x.error, `${l}: ${x.error}`);
const b = await launch();
const p = await b.newPage();
await p.goto('file://' + path.join(stage, 'desktop.html'));
const w = await p.evaluate(() => [...document.querySelectorAll('path')].map((e) => getComputedStyle(e).strokeWidth));
const fold = await p.evaluate(() => { document.getElementById('m').style.display = 'block'; const d = document.getElementById('d'), e = document.getElementById('e'); d.open = true;
  return [d, e].map((x) => { const s = x.querySelector('summary'); return [getComputedStyle(s).fontWeight, getComputedStyle(s, '::after').transform !== 'none', getComputedStyle(x.querySelector('div')).opacity]; }); });
await b.close();
assert.deepEqual(w, ['1.5px', '3px'], 'each icon keeps its line: ' + JSON.stringify(w));
assert.deepEqual(fold, [['700', true, '1'], ['400', false, '0']], 'the opened row looks open, the shut one shut: ' + JSON.stringify(fold));
console.log('own-css attr var: ok');
