// An element the owner's code takes out of the page before our stylesheet is measured still gets a look: its twin's.
// Linker's press carousel (Webflow round 1, 2026-12-10): the real Swiper threw away the saved copies of its end slides
// and made new ones while we measured, so the saved ones had no look at all, drew their pictures full size, and made
// every card in the row 1,280 px tall wherever the owner's code was not running.
// And where the code has put a new element of its own in the saved one's place (Fondation Rilke's quote, written again
// by the owner's code), the new one is measured for it, so the copy visitors see keeps the look.
// Usage: node test-own-css-twin.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { ownCss } from './own-css.mjs';
import { launch } from './lib.mjs';

const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'pvtwin-'));
fs.mkdirSync(path.join(stage, 'a'));
const pic = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="900" height="600"><rect width="900" height="600" fill="#369"/></svg>');
const card = (n, extra = '') => `<div class="card${extra}" data-n="${n}"><a class="link"><img class="pic" src="${pic}"><span class="t">Card ${n}</span></a></div>`;
const page = `<!doctype html><html><head><style>body{margin:0;background:#fff;font:14px sans-serif}
.row{display:flex;gap:10px;width:640px}.card{flex:0 0 150px;width:150px}.link{display:flex;flex-direction:column}
.pic{width:100%;aspect-ratio:3/2;object-fit:cover}.t{padding:6px;background:#eee}.card.on .t{background:#fc0}.qs{background:#136;color:#fff;padding:4px}</style></head><body>
<div class="row">${card(3, ' copy')}${card(1, ' on')}${card(2)}${card(3)}</div>
<div class="quote"><span class="qs">Hier</span></div>
<script data-pv-owner="0">{try{
var q=document.querySelector('.quote');q.innerHTML='<span class="qs">Hier</span>';
var c=document.querySelector('.copy'),all=document.querySelectorAll('.card'),k=all[all.length-1].cloneNode(true);c.parentNode.insertBefore(k,c);c.remove();
}catch(e){}}</script>
</body></html>`;
for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(stage, `${l}.html`), page);
const r = await ownCss(stage);
for (const [l, x] of Object.entries(r.layouts)) { assert.ok(!x.error, `${l}: ${x.error}`); assert.equal(x.diffPct, 0, `${l}: our stylesheet draws the page as before (${x.diffPct}%)`); assert.equal(x.twins, 4, `${l}: the saved card and the three parts inside it took a twin's look`); assert.equal(x.adopted, 1, `${l}: the quote the code wrote again was measured in the saved one's place`); }
const out = fs.readFileSync(path.join(stage, 'desktop.html'), 'utf8');
fs.writeFileSync(path.join(stage, 'alone.html'), out.replace(/<script\b[^>]*data-pv-owner="\d+"[^>]*>[\s\S]*?<\/script>/g, ''));
const b = await launch();
const p = await b.newPage();
await p.goto('file://' + path.join(stage, 'alone.html')); await p.waitForTimeout(300);
const got = await p.evaluate(() => [...document.querySelectorAll('.card')].map((c) => [c.offsetWidth, c.querySelector('img').offsetWidth, c.querySelector('img').offsetHeight, getComputedStyle(c.querySelector('.t')).backgroundColor]));
const bands = [];
for (const f of ['alone.html', 'desktop.html']) { await p.goto('file://' + path.join(stage, f)); await p.waitForTimeout(300); bands.push(await p.evaluate(() => getComputedStyle(document.querySelector('.qs')).backgroundColor)); }
await b.close();
assert.deepEqual(bands, ['rgb(17, 51, 102)', 'rgb(17, 51, 102)'], `the quote keeps its band with and without the owner's code: ${bands}`);
assert.deepEqual(got[0], got[3], `the saved copy of card 3 looks like card 3: ${JSON.stringify(got)}`);
assert.deepEqual(got[0], [150, 150, 100, 'rgb(238, 238, 238)'], `at the card's size, not the picture's own: ${JSON.stringify(got)}`);
assert.equal(got[1][3], 'rgb(255, 204, 0)', `and the marked card keeps its own look: ${JSON.stringify(got)}`);
console.log('own-css twin: ok');
process.exit(0);
