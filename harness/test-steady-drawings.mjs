// Owner code that draws in boxes it builds (Sander Martens' water ripple over each section picture, gap row 118) starts
// afresh in the copy even when the capture kept a still of only some of its drawings: the copy saved one box empty and
// one with a still, so the code, which draws in both, was taken out and the ripple stood still. Drawings are left
// aside when checking that the restarted code leaves the page as captured. Usage: node test-steady-drawings.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { steady } from './steady.mjs';
import { launch } from './lib.mjs';

const css = '.pic{position:relative;width:300px;height:200px;background:#345}.ripple{position:absolute;inset:0}.ripple canvas{display:block;width:100%;height:100%}';
const owner = `<script data-pv-owner="0">{const Date=window.__pvDate||window.Date,Math=window.__pvMath||window.Math;try{
document.querySelectorAll('.pic').forEach(function(p){var o=document.createElement('div');o.className='ripple';var c=document.createElement('canvas');c.width=300;c.height=200;o.appendChild(c);p.appendChild(o);
var x=c.getContext('2d'),t=0;(function f(){t++;x.fillStyle='hsl('+(t%360)+',60%,50%)';x.fillRect(0,0,300,200);requestAnimationFrame(f)})()});
}catch(e){}}</script>`;
// As captured: the first box's drawing saved as a still, the second box empty.
const page = `<!doctype html><html><head><style>${css}</style></head><body>
<div class="pic"><div class="ripple"><img data-pv-canvas="1" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" style="width:300px;height:200px"></div></div>
<div class="pic"><div class="ripple"></div></div>${owner}</body></html>`;
const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'pvsd-'));
for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(stage, `${l}.html`), page);
const site = fs.mkdtempSync(path.join(os.tmpdir(), 'pvsds-'));
for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(site, `rendered-${l}.html`), `<html><head><style>${css}</style></head><body></body></html>`);
const rep = await steady(stage, site);
assert.equal(rep.restarted?.length, 2, `the drawing code starts afresh in both layouts: ${JSON.stringify(rep)}`);
assert.ok(!rep.frozen.length, 'nothing taken out');
const b = await launch();
const p = await b.newPage();
await p.goto('file://' + path.join(stage, 'desktop.html')); await p.waitForTimeout(400);
const st = await p.evaluate(() => [...document.querySelectorAll('.pic')].map((x) => x.querySelectorAll('.ripple').length + ':' + x.querySelectorAll('canvas').length));
await b.close();
assert.deepEqual(st, ['1:1', '1:1'], `each box has one drawing, drawn live: ${st}`);
console.log('steady drawings: ok');
process.exit(0);
