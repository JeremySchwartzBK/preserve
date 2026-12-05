// The site's rules keyed on marks the owner's own code sets on elements it builds afresh stay in our stylesheet:
// Strong Sites' heading rebuilds the word in a new span marked data-sk-loop-animate, fades it in and out, and swaps
// the word when the fade ends. The new span never gets our classes, so without the rule the fade never ran and the
// heading stayed on one word (gap row 119, Dec 5).
// Usage: node test-own-css-owner-marks.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { ownCss } from './own-css.mjs';
import { launch } from './lib.mjs';

const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'pvocm-'));
fs.mkdirSync(path.join(stage, 'a'));
const page = `<!doctype html><html><head><style>body{margin:0;font:32px sans-serif;background:#fff}
@keyframes fadeLoop{0%{opacity:0}20%{opacity:1}80%{opacity:1}100%{opacity:0}}
[data-loop] span{display:inline-block;opacity:0}[data-loop] span[data-loop-on]{animation:fadeLoop .6s ease-in-out forwards}</style></head><body>
<h1>get a site <b id="w"></b></h1>
<script data-pv-owner="0">{const Date=window.__pvDate||window.Date,Math=window.__pvMath||window.Math;try{
var w=document.getElementById('w'),items=['that WORKS','you LOVE','that GROWS'],x=0;
function cycle(){w.innerHTML='';var b=document.createElement('span');b.setAttribute('data-loop','');var j=document.createElement('span');b.appendChild(j);w.appendChild(b);
j.textContent=items[x];j.setAttribute('data-loop-on','');x=(x+1)%items.length;j.addEventListener('animationend',cycle,{once:true})}
cycle();
}catch(e){}}</script>
</body></html>`;
for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(stage, `${l}.html`), page);
const r = await ownCss(stage);
for (const [l, x] of Object.entries(r.layouts)) assert.ok(!x.error, `${l}: ${x.error}`);
const b = await launch();
const p = await b.newPage();
await p.goto('file://' + path.join(stage, 'desktop.html'));
const seen = new Set();
for (let i = 0; i < 20; i++) { await p.waitForTimeout(100); seen.add(await p.evaluate(() => document.getElementById('w').textContent)); }
await b.close();
assert.ok(seen.size >= 2, `the heading moves on to the next words: ${[...seen].join(' / ')}`);
console.log('own-css owner marks: ok');
process.exit(0);
