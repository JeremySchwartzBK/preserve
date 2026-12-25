// A carousel that the site's own code runs in the copy (the row carries .swiper again, and our stand-in has stepped
// aside) is held still while our own tools read the copy: its self-play stopped, the row back on its first card.
// Linker (Webflow) has one Swiper row that glides on by itself; our players rest under __pvStill and the site's did
// not, so the row stood somewhere else at each look and the copy opened wide never matched the same copy resized wide
// (breaks-on-resize 2.6% and 3.5%; redo round, 2026-12-25). A visitor's copy is not touched.
// Usage: node test-swiper-own-held-still.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { snapshotDom } from './capture.mjs';
import { SLIDER_SCRIPT } from './build.mjs';

const ROW = `<!doctype html><style>body{margin:0}.swiper{width:800px;overflow:hidden}.swiper-wrapper{display:flex}.swiper-slide{flex:0 0 auto;width:395px;height:200px;margin-right:10px;background:#ccd}</style>
<div class="swiper swiper-initialized swiper-horizontal"><div class="swiper-wrapper">${Array.from({ length: 6 }, (_, i) => `<div class="swiper-slide${i ? '' : ' swiper-slide-active'}">${i}</div>`).join('')}</div></div>`;
const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
const live = await browser.newPage({ viewport: { width: 1000, height: 600 } });
await live.setContent(ROW + `<script>document.querySelector('.swiper').swiper = { params: { effect: 'slide', speed: 300, slidesPerView: 2, spaceBetween: 10, loop: true, autoplay: { delay: 100 } }, autoplay: { running: true }, slides: document.querySelectorAll('.swiper-slide'), realIndex: 0, activeIndex: 0 };</script>`);
await live.evaluate(snapshotDom);
assert.ok(await live.getAttribute('.swiper', 'data-pv-swiper'), 'the row is recorded');
const html = await live.evaluate(() => { for (const s of document.querySelectorAll('script')) s.remove(); return '<!doctype html>' + document.documentElement.outerHTML; });
// The site's own code, kept in the copy, starts its carousel a moment after the page opens and glides the row on.
const OWNER = `<script>setTimeout(function(){var el=document.querySelector('.swiper'),w=el.querySelector('.swiper-wrapper'),x=0,t=setInterval(function(){x-=40;w.style.transform='translate3d('+x+'px,0,0)'},100);
el.swiper={params:{},autoplay:{stop:function(){clearInterval(t)}},slideToLoop:function(){x=0;w.style.transform='translate3d(0px,0,0)'}}},500)</script>`;
const run = async (init) => {
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 600 } }); if (init) await ctx.addInitScript(init);
  const p = await ctx.newPage(); await p.setContent(html.replace('</body>', SLIDER_SCRIPT + OWNER + '</body>'));
  const x = () => p.evaluate(() => Math.round(new DOMMatrix(getComputedStyle(document.querySelector('.swiper-wrapper')).transform).m41));
  await p.waitForTimeout(1600); const a = await x(); await p.waitForTimeout(800); const b = await x(); await ctx.close(); return [a, b];
};
assert.deepEqual(await run(() => { window.__pvStill = true; }), [0, 0], 'held on its first card while our tools read the copy');
const off = await run(() => { window.__pvStill = true; window.__pvNoOwnHold = true; });
assert.ok(off[0] < -100 && off[1] < off[0], 'with the rule off it glides on as before: ' + off);
const visitor = await run(null);
assert.ok(visitor[0] < -100 && visitor[1] < visitor[0], 'a visitor\'s copy is not touched: ' + visitor);
await browser.close();
console.log('swiper, own carousel held still: ok');
