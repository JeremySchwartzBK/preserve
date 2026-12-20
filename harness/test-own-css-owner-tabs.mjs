// A row of tabs made of plain links, each inside its own list item (list > item > paragraph > link): the owner's code
// moves one class along as a tab is chosen. The links are not side by side and carry no class of their own, so only
// the tab lit when the page was saved had the lit look in our stylesheet; the others switched the list and stayed
// plain (a designer's resources tabs, spot check 4, 2026-12-19). Usage: node test-own-css-owner-tabs.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { ownCss } from './own-css.mjs';
import { launch } from './lib.mjs';

const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'pvoct-'));
fs.mkdirSync(path.join(stage, 'a'));
const page = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif;background:#fff}
ol{list-style:none;display:flex;gap:12px;margin:20px;padding:0}ol p{margin:0}ol a{padding:4px 8px;color:#222;text-decoration:none}
ol a.trigger-active{background-color:rgb(219, 208, 167)}
.other p a{color:#222}</style></head><body>
<ol><li><p><a href="#one" class="trigger-active">One</a></p></li><li><p><a href="#two">Two</a></p></li><li><p><a href="#three">Three</a></p></li></ol>
<div class="other"><p><a href="#x">Not a tab</a></p></div>
<script data-pv-owner="0">{const Date=window.__pvDate||window.Date,Math=window.__pvMath||window.Math;try{
var ts=document.querySelectorAll('ol a');
ts.forEach(function(t){t.addEventListener('click',function(ev){ev.preventDefault();ts.forEach(function(x){x.classList.remove('trigger-active')});t.classList.add('trigger-active')})});
}catch(e){}}</script>
</body></html>`;
for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(stage, `${l}.html`), page);
const r = await ownCss(stage);
for (const [l, x] of Object.entries(r.layouts)) assert.ok(!x.error, `${l}: ${x.error}`);
const b = await launch();
const p = await b.newPage();
await p.goto('file://' + path.join(stage, 'desktop.html'));
await p.waitForTimeout(300);
const look = () => p.evaluate(() => [...document.querySelectorAll('ol a')].map((a) => getComputedStyle(a).backgroundColor));
const lit = 'rgb(219, 208, 167)', plain = 'rgba(0, 0, 0, 0)';
assert.deepEqual(await look(), [lit, plain, plain], 'at rest the first tab is lit');
await p.locator('ol a').nth(1).click(); await p.waitForTimeout(300);
assert.deepEqual(await look(), [plain, lit, plain], 'the second tab is lit once chosen: ' + JSON.stringify(await look()));
await p.locator('ol a').nth(2).click(); await p.waitForTimeout(300);
assert.deepEqual(await look(), [plain, plain, lit], 'the third tab is lit once chosen: ' + JSON.stringify(await look()));
await b.close();
console.log('own-css owner tabs: ok');
process.exit(0);
