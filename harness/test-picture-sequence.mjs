// A picture sequence the owner's code plays as the visitor scrolls through a section it holds (Strong Sites, gap row
// 123) plays in the copy: the code starts afresh (steady.mjs takes away the box GSAP held the section in at capture,
// .pin-spacer, without the section, and the move the capture recorded on it), the pictures it asks for by an address it
// puts together reach the copy's files (build.mjs IMG_MAP), and the page-wide sizes it names stay (own-css.mjs).
// Usage: node test-picture-sequence.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { steady } from './steady.mjs';
import { IMG_MAP } from './build.mjs';
import { launch } from './lib.mjs';
import { ownCss } from './own-css.mjs';

const css = 'body{margin:0}.pad{height:900px}#sec{height:600px;background:#fcf7f0;position:relative}.stage{position:absolute;inset:0}';
// The owner's code: holds the section (a box around it, as GSAP does), builds a stage with a drawing in it, and loads
// its pictures from a folder's address plus each file's name.
const owner = `<script data-pv-owner="0">{const Date=window.__pvDate||window.Date,Math=window.__pvMath||window.Math;try{
var BASE="/frozen-opt/x/img.host/content/", FR=["a/f1.png","2/f2.png"];
var sec=document.getElementById('sec'),sp=document.createElement('div');sp.className='pin-spacer';sp.style.paddingBottom='400px';sec.parentNode.insertBefore(sp,sec);sp.appendChild(sec);
var st=document.createElement('div');st.className='stage';var c=document.createElement('canvas');st.appendChild(c);sec.insertBefore(st,sec.firstChild);
window.__seen=[];FR.forEach(function(p){var i=new Image;i.onload=function(){window.__seen.push(p)};i.src=BASE+p+'?format=1000w'});
}catch(e){}}</script>`;
// As captured: the section inside GSAP's box, the stage the code built, and the move the capture recorded.
const page = `<!doctype html><html><head><style>${css}</style></head><body><div class="pad"></div>
<div class="pin-spacer z1" style="padding-bottom:400px"><section id="sec" data-pv-scroll='[[0,"none",1],[400,"matrix(1, 0, 0, 1, 0, 400)",1]]'><div class="stage z2"><canvas class="z3"></canvas></div><h2>Words</h2></section></div>
<div class="pad"></div>${owner}</body></html>`;
const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'pvps-'));
fs.mkdirSync(path.join(stage, 'a'));
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
for (const f of ['f1.png', 'p2.png']) fs.writeFileSync(path.join(stage, 'a', f), png);
for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(stage, `${l}.html`), page);
const site = fs.mkdtempSync(path.join(os.tmpdir(), 'pvpss-'));
for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(site, `rendered-${l}.html`), `<html><head><style>${css}</style></head><body></body></html>`);
const rep = await steady(stage, site);
assert.equal(rep.restarted?.length, 2, `the code starts afresh in both layouts: ${JSON.stringify(rep)}`);
assert.ok(!rep.frozen.length, 'nothing taken out');
const html = fs.readFileSync(path.join(stage, 'desktop.html'), 'utf8')
  .replace('<head>', '<head>' + IMG_MAP({ '/frozen-opt/x/img.host/content/2/f2.png?format=1000w': 'a/p2.png' }));
assert.ok(!/data-pv-scroll/.test(html), 'the recorded move is gone: the code holds the section itself');
fs.writeFileSync(path.join(stage, 'desktop.html'), html);
const b = await launch();
const p = await b.newPage();
await p.goto('file://' + path.join(stage, 'desktop.html')); await p.waitForTimeout(500);
const st = await p.evaluate(() => ({ spacers: document.querySelectorAll('.pin-spacer').length, inSpacer: document.getElementById('sec').parentElement.className, stages: document.querySelectorAll('.stage').length, words: document.querySelectorAll('#sec h2').length, seen: window.__seen.slice().sort() }));
await b.close();
assert.deepEqual(st, { spacers: 1, inSpacer: 'pin-spacer', stages: 1, words: 1, seen: ['2/f2.png', 'a/f1.png'] }, JSON.stringify(st));

// The page-wide size the code's stage reads (var(--seq-scale), set on :root by the site's stylesheet) stays when our
// stylesheet replaces the site's.
const vs = fs.mkdtempSync(path.join(os.tmpdir(), 'pvpsv-'));
fs.mkdirSync(path.join(vs, 'a'));
const vpage = `<!doctype html><html><head><style>:root{--seq-scale:80%}body{margin:0}#box{width:500px;height:300px;position:relative}</style></head><body><div id="box"></div>
<script data-pv-owner="0">{const Date=window.__pvDate||window.Date,Math=window.__pvMath||window.Math;try{
var c=document.createElement('canvas');c.id='cv';c.style.cssText='display:block;width:var(--seq-scale);height:var(--seq-scale)';document.getElementById('box').appendChild(c);
}catch(e){}}</script></body></html>`;
for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(vs, `${l}.html`), vpage);
const r = await ownCss(vs);
for (const [l, x] of Object.entries(r.layouts)) assert.ok(!x.error, `${l}: ${x.error}`);
const b2 = await launch(); const p2 = await b2.newPage();
await p2.goto('file://' + path.join(vs, 'desktop.html')); await p2.waitForTimeout(200);
const w = await p2.evaluate(() => Math.round(document.getElementById('cv').getBoundingClientRect().width));
await b2.close();
assert.equal(w, 400, `the drawing keeps the site's size (${w})`);
console.log('picture sequence: ok');
process.exit(0);
