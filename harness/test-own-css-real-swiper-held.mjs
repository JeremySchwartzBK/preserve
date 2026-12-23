// A slideshow the owner's kept code runs with the real Swiper and that turns by itself is held still while the copy's
// own styles are read (own-css.mjs HOLD_REAL_SWIPERS). wepropel.org, Dec 23: its testimonials turn every 6 s; the
// looks of its dots were read while it turned, and in the copy one dot was lit for good while the dot of the slide on
// show was not. The stand-in page: three dots, the lit one dark, and owner code that moves "lit" along every 150 ms
// the way Swiper's autoplay does (stopped through swiper.autoplay.stop()). In the copy, whichever dot carries the
// lit mark is dark and the other two are clear.
// Usage: node test-own-css-real-swiper-held.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { ownCss } from './own-css.mjs';

const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'pvocs-'));
fs.mkdirSync(path.join(stage, 'a'));
const page = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif;background:#fff}
.swiper{width:600px;height:200px;background:#eee;position:relative}
.swiper-pagination-bullet{display:block;width:14px;height:14px;margin:6px;border-radius:50%;border:2px solid rgb(4,58,55);background-color:transparent}
.swiper-pagination-bullet-active{background-color:rgb(4,58,55)}</style></head><body>
<h1>Testimonials</h1><div class="swiper swiper-initialized" data-pv-swiper='{"id":0,"autoplay":6000,"loop":true}'><div class="swiper-wrapper"><div class="swiper-slide swiper-slide-active">One</div><div class="swiper-slide">Two</div><div class="swiper-slide">Three</div></div>
<div class="swiper-pagination"><span class="swiper-pagination-bullet"></span><span class="swiper-pagination-bullet swiper-pagination-bullet-active"></span><span class="swiper-pagination-bullet"></span></div></div>
<script data-pv-owner="0">{const Date=window.__pvDate||window.Date,Math=window.__pvMath||window.Math;try{
var sw=document.querySelector('.swiper'),d=[].slice.call(sw.querySelectorAll('.swiper-pagination-bullet')),s=[].slice.call(sw.querySelectorAll('.swiper-slide')),k=1;
var a={running:true,stop:function(){a.running=false;clearInterval(t)}};
var t=setInterval(function(){k=(k+1)%3;d.forEach(function(e,i){e.classList.toggle('swiper-pagination-bullet-active',i===k)});s.forEach(function(e,i){e.classList.toggle('swiper-slide-active',i===k)})},150);
sw.swiper={autoplay:a};
}catch(e){}}</script>
</body></html>`;
for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(stage, `${l}.html`), page);
const r = await ownCss(stage);
for (const [l, x] of Object.entries(r.layouts)) assert.ok(!x.error, `${l}: ${x.error}`);
// The copy as a visitor's browser draws it once the owner's code no longer turns it: move the lit mark by hand.
const html = fs.readFileSync(path.join(stage, 'desktop.html'), 'utf8').replace(/<script data-pv-owner[\s\S]*?<\/script>/g, '');
const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
const p = await browser.newPage({ viewport: { width: 1440, height: 900 } }); await p.setContent(html);
for (let k = 0; k < 3; k++) {
  const looks = await p.evaluate((k) => { const d = [...document.querySelectorAll('.swiper-pagination-bullet')]; d.forEach((e, i) => e.classList.toggle('swiper-pagination-bullet-active', i === k)); return d.map((e) => getComputedStyle(e).backgroundColor); }, k);
  looks.forEach((c, i) => assert.equal(c, i === k ? 'rgb(4, 58, 55)' : 'rgba(0, 0, 0, 0)', `lit mark on dot ${k + 1}: dot ${i + 1} is ${c} (${JSON.stringify(looks)})`));
}
await browser.close(); fs.rmSync(stage, { recursive: true, force: true });
console.log('ok: a real Swiper that turns by itself is held while the looks of its dots are read');
