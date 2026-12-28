// A carousel the owner's kept code runs with the real Swiper keeps each slide's look as the slide in view moves, and our
// stand-in steps aside for it. Volatus (Webflow round 1, 2026-12-10): the slide in view is full size and clear, the rest
// faded. Our stylesheet was written with the real Swiper on the first slide while the saved page marks another, and the
// stand-in then swapped look names by the saved marks, so every slide but one wore the wrong look.
// Usage: node test-own-css-real-swiper.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { ownCss } from './own-css.mjs';
import { SLIDER_SCRIPT } from './build.mjs';
import { launch } from './lib.mjs';

const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'pvors-'));
fs.mkdirSync(path.join(stage, 'a'));
const slide = (i, on) => `<div class="swiper-slide${on ? ' swiper-slide-active' : ''}" style="background:hsl(${i * 80} 60% 45%)"></div>`;
// The stand-in of the real library: marks its element .swiper, starts on the first slide, moves the mark on "next".
const owner = `<script data-pv-owner="0">{try{
var el=document.querySelector('.swiper'),sl=el.querySelectorAll('.swiper-slide'),k=0,A='swiper-slide-'+'active';
function mark(){sl.forEach(function(s,i){s.classList.toggle(A,i===k)})}
el.swiper={};mark();el.querySelector('.swiper-button-next').addEventListener('click',function(){k=(k+1)%sl.length;mark()});
}catch(e){}}</script>`;
const page = `<!doctype html><html><head><style>body{margin:0;background:#fff}
.swiper{width:400px;overflow:hidden;position:relative}.swiper-wrapper{display:flex}
.swiper-slide{flex:0 0 auto;width:200px;height:80px;opacity:.4}.swiper-slide-active{opacity:1}
.swiper-button-next{width:40px;height:20px;background:#000}</style></head><body>
<div class="swiper swiper-initialized" data-pv-swiper='{"id":0,"effect":"slide","speed":0,"loop":false,"autoplay":0}'>
<div class="swiper-wrapper">${[0, 1, 2, 3].map((i) => slide(i, i === 1)).join('')}</div><div class="swiper-button-next"></div></div>
${SLIDER_SCRIPT}${owner}</body></html>`;
for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(stage, `${l}.html`), page);
const r = await ownCss(stage);
for (const [l, x] of Object.entries(r.layouts)) { assert.ok(!x.error, `${l}: ${x.error}`); assert.equal(x.diffPct, 0, `${l}: our stylesheet draws the page as before (${x.diffPct}%)`); }
const out = fs.readFileSync(path.join(stage, 'desktop.html'), 'utf8');
fs.writeFileSync(path.join(stage, 'alone.html'), out.replace(/<script\b[^>]*data-pv-owner="\d+"[^>]*>[\s\S]*?<\/script>/g, ''));
const b = await launch();
const looks = (p) => p.evaluate(() => [...document.querySelectorAll('.swiper-slide')].map((s) => getComputedStyle(s).opacity));
const p = await b.newPage();
await p.goto('file://' + path.join(stage, 'desktop.html')); await p.waitForTimeout(300);
assert.deepEqual(await looks(p), ['1', '0.4', '0.4', '0.4'], 'with the real code running, its slide in view is the clear one');
await p.locator('.swiper-button-next').click(); await p.waitForTimeout(300);
assert.deepEqual(await looks(p), ['0.4', '1', '0.4', '0.4'], 'a press of "next" moves on one slide, moved by the real code alone');
// Without the owner's code (how our stylesheet's own check photographs the page) the stand-in runs the carousel from the saved marks.
const q = await b.newPage();
await q.goto('file://' + path.join(stage, 'alone.html')); await q.waitForTimeout(300);
assert.deepEqual(await looks(q), ['0.4', '1', '0.4', '0.4'], 'without it, the slide the saved page marks is the clear one');
await q.locator('.swiper-button-next').click(); await q.waitForTimeout(300);
assert.deepEqual(await looks(q), ['0.4', '0.4', '1', '0.4'], 'and our stand-in moves it on');

// A row our own slider plays, whose theme shows the words only on the marked slide and fills a bar inside the marked dot
// (LeTAO, Shopify, 2026-12-27): both follow the slides, whichever slide was up when the page was saved.
process.env.PRESERVE_PLATFORM = 'shopify';
const page2 = `<!doctype html><html><head><style>body{margin:0;background:#fff}.swiper{width:400px;overflow:hidden;position:relative}.swiper-wrapper{display:flex}
.swiper-slide{flex:0 0 auto;width:400px;height:80px}.words{display:block;height:20px;background:#fff}.hero.swiper-slide:not(.swiper-slide-active):not(.single) .words{display:none!important}
.swiper-pagination-bullet{display:inline-block;width:60px;height:5px;background:#ccc}.swiper-pagination-bullet b{display:block;height:5px;width:0;background:#000}.swiper-pagination-bullet-active b{width:100%}
.swiper-button-next{width:40px;height:20px;background:#000}</style></head><body>
<div class="swiper swiper-initialized" data-pv-swiper='{"id":0,"effect":"slide","speed":0,"loop":false,"autoplay":0}'>
<div class="swiper-wrapper">${[0, 1, 2].map((i) => `<div class="hero swiper-slide${i === 1 ? ' swiper-slide-active' : ''}" style="background:hsl(${i * 80} 60% 45%)"><p class="words">Words ${i}</p></div>`).join('')}</div>
<div class="swiper-pagination">${[0, 1, 2].map((i) => `<span class="swiper-pagination-bullet${i === 1 ? ' swiper-pagination-bullet-active' : ''}"><b></b></span>`).join('')}</div><div class="swiper-button-next"></div></div>
${SLIDER_SCRIPT}</body></html>`;
const inside = async (off) => {
  process.env.PRESERVE_OFF = off;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pvors-')); fs.mkdirSync(path.join(dir, 'a'));
  for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(dir, `${l}.html`), page2);
  const r = await ownCss(dir); for (const x of Object.values(r.layouts)) assert.ok(!x.error && x.diffPct === 0, `drawn as before: ${x.error || x.diffPct}`);
  const p = await b.newPage(); await p.goto('file://' + path.join(dir, 'desktop.html')); await p.waitForTimeout(300);
  const read = () => p.evaluate(() => [...document.querySelectorAll('.words')].map((e) => (e.offsetHeight ? 'w' : '-')).join('') + ' ' + [...document.querySelectorAll('.swiper-pagination-bullet b')].map((e) => e.offsetWidth).join());
  const out = [await read()]; await p.locator('.swiper-button-next').click(); await p.waitForTimeout(300); out.push(await read()); await p.close(); return out;
};
assert.deepEqual(await inside(''), ['-w- 0,60,0', '--w 0,0,60'], 'the words and the filled bar go along with the slide');
assert.deepEqual(await inside('slideInsides'), ['-w- 0,60,0', '-w- 0,60,0'], 'with the rule off they stay where they were saved');
await b.close();
console.log('own-css real swiper: ok');
process.exit(0);
