// A Swiper carousel whose arrows are a theme's own buttons (not .swiper-button-next) still moves in the copy, and the
// arrow the site shows switched off at the row's end is switched on and off as the row moves (Half Baked Harvest's
// carousel__navigation-button, first Shopify round 2026-12-09).
// Usage: node test-swiper-own-arrows.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { snapshotDom } from './capture.mjs';
import { SLIDER_SCRIPT } from './build.mjs';

const PAGE = `<!doctype html><style>body{margin:0}.swiper-outer{width:800px;overflow:hidden}.swiper-wrapper{display:flex}.swiper-slide{flex:0 0 auto;width:395px;height:200px;margin-right:10px;background:#ccd}
.nav{width:40px;height:40px}.nav.swiper-button-disabled{opacity:.3;pointer-events:none}</style>
<div class="carousel swiper-outer swiper-initialized swiper-horizontal"><div class="swiper-wrapper">${Array.from({ length: 6 }, (_, i) => `<div class="swiper-slide${i ? '' : ' swiper-slide-active'}">${i}</div>`).join('')}</div></div>
<button class="nav nav--back swiper-button-disabled" id="back" disabled>&lt;</button><button class="nav nav--forward" id="fwd">&gt;</button>
<script>const el = document.querySelector('.swiper-outer'); el.swiper = { params: { effect: 'slide', speed: 0, slidesPerView: 2, spaceBetween: 10 }, navigation: { nextEl: document.getElementById('fwd'), prevEl: [document.getElementById('back')] } };</script>`;

const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
const live = await browser.newPage({ viewport: { width: 1000, height: 600 } });
await live.setContent(PAGE);
await live.evaluate(snapshotDom);
const cfg = JSON.parse(await live.getAttribute('.swiper-outer', 'data-pv-swiper'));
assert.equal(await live.getAttribute('#fwd', 'data-pv-swiper-next'), String(cfg.id));
assert.equal(await live.getAttribute('#back', 'data-pv-swiper-prev'), String(cfg.id));
assert.deepEqual(cfg.off, { opacity: ['0.3', '1'], 'pointer-events': ['none', 'auto'] });

const html = await live.evaluate(() => { for (const s of document.querySelectorAll('script')) s.remove(); return '<!doctype html>' + document.documentElement.outerHTML; });
const copy = await browser.newPage({ viewport: { width: 1000, height: 600 } });
await copy.setContent(html.replace('</body>', SLIDER_SCRIPT + '</body>'));
const x = () => copy.evaluate(() => Math.round(new DOMMatrix(getComputedStyle(document.querySelector('.swiper-wrapper')).transform).m41));
const look = (id) => copy.evaluate((id) => { const c = getComputedStyle(document.getElementById(id)); return c.opacity + ' ' + c.pointerEvents; }, id);
assert.equal(await x(), 0);
await copy.click('#fwd'); await copy.waitForTimeout(200);
assert.equal(await x(), -405, 'the theme\'s own forward button moves the row one slide');
assert.equal(await look('back'), '1 auto', 'the back button is switched on once the row has moved');
// Swiper also sets "disabled" and its own class on a button at the row's end: left as captured, the back button of
// Half Baked Harvest's collection row could never be pressed in the copy, and the forward one never said it was at
// the end, so the check read "next does nothing" there (first Shopify round, 2026-12-09).
const state = (id) => copy.evaluate((id) => { const b = document.getElementById(id); return b.disabled + ' ' + b.classList.contains('swiper-button-disabled'); }, id);
assert.equal(await state('back'), 'false false', 'and can be pressed');
for (let k = 0; k < 5; k++) await copy.evaluate(() => document.getElementById('fwd').click());
await copy.waitForTimeout(200);
assert.equal(await x(), -1620, 'it stops at the last full view');
assert.equal(await look('fwd'), '0.3 none', 'the forward button is switched off at the end');
assert.equal(await state('fwd'), 'true true');
for (let k = 0; k < 6; k++) await copy.evaluate(() => document.getElementById('back').click());
await copy.waitForTimeout(200);
assert.equal(await x(), 0); assert.equal(await look('back'), '0.3 none'); assert.equal(await state('back'), 'true true'); assert.equal(await state('fwd'), 'false false');
await browser.close();
console.log('swiper-own-arrows: ok');
