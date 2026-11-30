// Class names the owner's own code switches keep their look in our stylesheet: Breathpod's phone pictures and the dots
// under them stayed on the first one while the owner's code moved "active" along (Jeremy's review, 2026-11-30).
// Usage: node test-own-css-owner-classes.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { ownCss } from './own-css.mjs';
import { launch } from './lib.mjs';

const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'pvocc-'));
fs.mkdirSync(path.join(stage, 'a'));
const page = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif;background:#fff}
.wrap{position:relative;width:200px;height:120px}.screen{position:absolute;inset:0;opacity:0;transition:opacity .4s}.screen.active{opacity:1}
.s1{background:#c33}.s2{background:#3c3}.s3{background:#33c}
.dots{display:flex;gap:6px;padding:8px}.dot{width:10px;height:10px;border-radius:50%;background:#999}.dot.active{background:#000}</style></head><body>
<div class="wrap"><div class="screen s1 active"></div><div class="screen s2"></div><div class="screen s3"></div></div>
<div class="dots"><span class="dot active"></span><span class="dot"></span><span class="dot"></span></div>
<script data-pv-owner="0">{const Date=window.__pvDate||window.Date,Math=window.__pvMath||window.Math;try{
var sc=document.querySelectorAll('.screen'),ds=document.querySelectorAll('.dot');
ds.forEach(function(d,i){d.addEventListener('click',function(){sc.forEach(function(s,j){s.classList.toggle('active',i===j)});ds.forEach(function(x,j){x.classList.toggle('active',i===j)})})});
}catch(e){}}</script>
</body></html>`;
for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(stage, `${l}.html`), page);
const r = await ownCss(stage);
for (const [l, x] of Object.entries(r.layouts)) assert.ok(!x.error, `${l}: ${x.error}`);
const out = fs.readFileSync(path.join(stage, 'desktop.html'), 'utf8');
const b = await launch();
const p = await b.newPage();
await p.goto('file://' + path.join(stage, 'desktop.html'));
await p.waitForTimeout(300);
await p.locator('.dot').nth(1).click(); await p.waitForTimeout(700);
const st = await p.evaluate(() => [[...document.querySelectorAll('.screen')].map((s) => getComputedStyle(s).opacity), [...document.querySelectorAll('.dot')].map((d) => getComputedStyle(d).backgroundColor)]);
await b.close();
assert.deepEqual(st[0], ['0', '1', '0'], `the second picture shows: ${JSON.stringify(st)}`);
assert.equal(st[1][1], 'rgb(0, 0, 0)', `the second dot is the dark one: ${JSON.stringify(st)}`);
assert.equal(st[1][0], 'rgb(153, 153, 153)', `the first dot is no longer dark: ${JSON.stringify(st)}`);
console.log('own-css owner classes: ok');
process.exit(0);
