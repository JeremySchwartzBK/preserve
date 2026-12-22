// A slideshow whose row and slides carry the site's own names, handed to Swiper as "wrapperClass" and "slideClass"
// (usual where the slides come from a Webflow collection list: CIM, a never-seen Webflow site, 2026-12-22). Our slider
// script knew a row and its slides only by Swiper's names, so the slideshow stood still and its arrows were dead. The
// capture marks them as Swiper holds them, without adding Swiper's names. Made-up page.
// Usage: node test-swiper-own-names.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { snapshotDom } from './capture.mjs';
import { SLIDER_SCRIPT, loopInOrder } from './build.mjs';
import * as cheerio from 'cheerio';

const html = `<!doctype html><body style="margin:0"><style>.arrow{display:inline-block;width:32px;height:32px;background:#333}
.rowbox{overflow:hidden;width:600px}.list{display:flex}.item{flex:0 0 190px;margin-right:15px;height:100px;background:#9ab}
.swiper-wrapper{outline:5px solid red}.swiper-slide{width:100%}</style>
<div class="outer"><div class="rowbox w-dyn-list swiper-initialized" id="a"><div class="list w-dyn-items" id="w">${[1, 2, 3, 4, 5, 6].map((j) => `<div class="item w-dyn-item${j === 1 ? ' swiper-slide-active' : ''}">${j}</div>`).join('')}</div></div>
<div class="arrows"><div class="arrow" id="p"></div><div class="arrow" id="n"></div></div></div>
<script>(function(){var a=document.getElementById('a'),w=document.getElementById('w');a.swiper={params:{effect:'slide',speed:100,loop:false,slidesPerView:3,spaceBetween:15,wrapperClass:'list',slideClass:'item'},wrapperEl:w,slides:[].slice.call(w.children),navigation:{nextEl:document.getElementById('n'),prevEl:document.getElementById('p')}}})();</script></body>`;
const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
const page = await browser.newPage({ viewport: { width: 900, height: 400 } }); await page.setContent(html);
await page.evaluate(`(${snapshotDom})()`);
const got = await page.evaluate(() => ({ w: document.getElementById('w').hasAttribute('data-pv-sw-w'), s: document.querySelectorAll('.item[data-pv-sw-s]').length, named: document.querySelectorAll('.swiper-wrapper, .swiper-slide').length, cfg: document.getElementById('a').getAttribute('data-pv-swiper') }));
assert.ok(got.w && got.s === 6, 'the row and its six slides are marked: ' + JSON.stringify(got));
assert.equal(got.named, 0, 'Swiper\'s own names are not added to them');
assert.ok(got.cfg, 'and the slideshow\'s settings are kept');
const saved = (await page.content()).replace(/<script>[\s\S]*?<\/script>/, '');
// The build's own steps find the row too (a looping one is put in order; here just that it does not throw on it).
loopInOrder(cheerio.load(saved));
await page.setContent(saved.replace('</body>', SLIDER_SCRIPT + '</body>'));
await page.waitForTimeout(300);
const first = () => page.evaluate(() => Math.round(document.querySelector('.item').getBoundingClientRect().left));
const press = async (id) => { const q = await (await page.$('#' + id)).boundingBox(); await page.mouse.click(q.x + q.width / 2, q.y + q.height / 2); await page.waitForTimeout(500); };
const x0 = await first();
await press('n');
const x1 = await first();
assert.ok(x1 < x0 - 100, '"next" moves the row on: ' + x0 + ' -> ' + x1);
await press('p');
assert.equal(await first(), x0, 'and "previous" brings it back');
await browser.close();
console.log('swiper own names: ok');
process.exit(0);
