// A reviews slideshow that moves up and down, three slides with dots at its side and no arrows, four screens below a
// hero slideshow of another make whose arrows are labelled "next slide" and "previous slide" (WePropel, a never-seen
// Webflow site, 2026-12-22). The capture took the hero's arrows for the reviews' (found "a few boxes up" on a page
// whose boxes lie flat), so in the copy they moved the reviews and the hero stood still; the reviews themselves stood
// on one slide with dead dots, because our slider script left every vertical slideshow alone and looked for dots only
// inside the slideshow's own box. Made-up page. Usage: node test-swiper-vertical-outside-dots.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { snapshotDom } from './capture.mjs';
import { SLIDER_SCRIPT } from './build.mjs';

const html = `<!doctype html><body style="margin:0"><style>.arrow{position:absolute;top:40px;width:32px;height:32px;background:#333}
.swiper{overflow:hidden;width:600px;height:200px}.swiper-wrapper{display:flex;flex-direction:column;height:100%}.swiper-slide{flex:0 0 auto;height:200px;background:#9ab}
.dot{display:block;width:14px;height:14px;margin:8px;background:#bbb}.dot.swiper-pagination-bullet-active{background:#000}</style>
<main><div id="hero" style="position:relative;height:300px"><div id="mask"></div>
<div aria-label="previous slide" role="button" aria-controls="mask" class="arrow" id="hp" style="left:10px"></div><div aria-label="next slide" role="button" aria-controls="mask" class="arrow" id="hn" style="right:10px"></div></div>
<div style="height:3000px"></div>
<div class="component"><div class="swiper swiper-initialized swiper-vertical" id="a"><div class="swiper-wrapper">${[1, 2, 3].map((j) => `<div class="swiper-slide${j === 1 ? ' swiper-slide-active' : ''}" style="height:200px">${j}</div>`).join('')}</div></div>
<div class="controls"><div class="swiper-pagination">${[1, 2, 3].map((j) => `<span class="swiper-pagination-bullet dot${j === 1 ? ' swiper-pagination-bullet-active' : ''}" role="button" id="d${j}"></span>`).join('')}</div></div></div></main>
<script>document.getElementById('a').swiper = { params: { direction: 'vertical', effect: 'slide', speed: 100, loop: true, slidesPerView: 1, spaceBetween: 0, autoplay: { enabled: true, delay: 6000 } }, navigation: {}, realIndex: 0, pagination: { bullets: [...document.querySelectorAll('.dot')] } };</script></body>`;
const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
const page = await browser.newPage({ viewport: { width: 900, height: 600 } }); await page.setContent(html);
await page.evaluate(`(${snapshotDom})()`);
const got = await page.evaluate(() => ({ cfg: JSON.parse(document.getElementById('a').getAttribute('data-pv-swiper')), hn: document.getElementById('hn').getAttribute('data-pv-swiper-next'), hp: document.getElementById('hp').getAttribute('data-pv-swiper-prev'), d: [...document.querySelectorAll('.dot')].map((e) => e.getAttribute('data-pv-swiper-dot')) }));
assert.ok(got.hn == null && got.hp == null, 'the hero slideshow\'s arrows are not taken for the reviews\': ' + JSON.stringify(got));
assert.equal(got.cfg.vert, 1, 'that it moves up and down is noted: ' + JSON.stringify(got.cfg));
assert.deepEqual(got.d, [0, 1, 2].map(() => String(got.cfg.id)), 'its dots, outside its box, are marked as its own');
await page.setContent((await page.content()).replace(/<script>[\s\S]*?<\/script>/, '').replace('</body>', SLIDER_SCRIPT + '</body>'));
await page.waitForTimeout(300);
await page.evaluate(() => document.getElementById('a').scrollIntoView());
const at = () => page.evaluate(() => { const s = document.getElementById('a').getBoundingClientRect(); return { on: [...document.querySelectorAll('.swiper-slide')].findIndex((e) => Math.abs(e.getBoundingClientRect().top - s.top) < 2), dot: [...document.querySelectorAll('.dot')].findIndex((e) => e.classList.contains('swiper-pagination-bullet-active')) }; });
assert.deepEqual(await at(), { on: 0, dot: 0 }, 'the copy opens on the first review');
const press = async (id) => { const q = await (await page.$('#' + id)).boundingBox(); await page.mouse.click(q.x + q.width / 2, q.y + q.height / 2); await page.waitForTimeout(400); };
await press('d3');
assert.deepEqual(await at(), { on: 2, dot: 2 }, 'a dot brings its review up and lights');
await press('d2');
assert.deepEqual(await at(), { on: 1, dot: 1 }, 'and another brings its own');
// The site's own timer moves it on by itself (six seconds on the page; shortened here).
await page.evaluate(() => { const e = document.getElementById('a'), c = JSON.parse(e.getAttribute('data-pv-swiper')); c.autoplay = 300; e.setAttribute('data-pv-swiper', JSON.stringify(c)); });
await page.setContent(await page.content()); await page.waitForTimeout(250);
const b0 = await at(); await page.waitForTimeout(700); const b1 = await at();
assert.ok(b1.on !== b0.on && b1.on === b1.dot, 'left alone it moves on by itself, the dot with it: ' + JSON.stringify([b0, b1]));
// A vertical slideshow the capture did not note as one slide at a time is left as saved.
await page.evaluate(() => { const e = document.getElementById('a'), c = JSON.parse(e.getAttribute('data-pv-swiper')); delete c.vert; c.autoplay = 0; e.setAttribute('data-pv-swiper', JSON.stringify(c)); });
await page.setContent(await page.content()); await page.waitForTimeout(250);
const c0 = await page.evaluate(() => document.querySelector('.swiper-wrapper').style.transform); await press('d1');
assert.equal(await page.evaluate(() => document.querySelector('.swiper-wrapper').style.transform), c0, 'any other vertical one is not touched');
await browser.close();
console.log('swiper vertical, outside dots: ok');
process.exit(0);
