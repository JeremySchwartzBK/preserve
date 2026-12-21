// A carousel saved while it was between slides carried two dots marked as the one on show (Eddie Rocket's hero, gap
// row 168): the copy's styles were measured for the wrong dot and its dots came out reversed. The capture leaves one
// dot on, the one for the slide the carousel says is on show. A row with one dot on is left as found, and so is one
// whose slide on show is unknown. Usage: node test-capture-swiper-one-dot.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { snapshotDom } from './capture.mjs';

const row = (id, on) => `<div class="swiper swiper-initialized" id="${id}"><div class="swiper-wrapper">${[0, 1, 2, 3].map((i) => `<div class="swiper-slide">S${i}</div>`).join('')}</div><div class="swiper-pagination">${[0, 1, 2, 3].map((i) => `<span class="swiper-pagination-bullet${on.includes(i) ? ' swiper-pagination-bullet-active' : ''}"${on.includes(i) ? ' aria-current="true"' : ''}></span>`).join('')}</div></div>`;
const html = `<!doctype html><html><head><style>.swiper{overflow:hidden}.swiper-wrapper{display:flex}.swiper-slide{flex:0 0 100%;height:50px}</style></head><body>
${row('two', [1, 3])}${row('none', [])}${row('one', [2])}${row('unknown', [0, 1])}
<script>var set = function (id, real) { document.getElementById(id).swiper = { realIndex: real, params: { effect: 'slide', speed: 600, loop: true, slidesPerView: 1, autoplay: { enabled: true, delay: 3000 } } }; };
set('two', 3); set('none', 1); set('one', 0); set('unknown', undefined);</script></body></html>`;
const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
const page = await browser.newPage({ viewport: { width: 800, height: 400 } }); await page.setContent(html);
await page.evaluate(`(${snapshotDom})()`);
const on = await page.evaluate(() => Object.fromEntries(['two', 'none', 'one', 'unknown'].map((id) => [id, [...document.querySelectorAll('#' + id + ' .swiper-pagination-bullet')].map((b, i) => (b.classList.contains('swiper-pagination-bullet-active') ? i : -1)).filter((i) => i >= 0)])));
const cur = await page.evaluate(() => [...document.querySelectorAll('#two [aria-current]')].length);
await browser.close();
assert.deepEqual(on.two, [3], 'two dots on: the one for the slide on show stays');
assert.equal(cur, 1, 'and one dot says it is the current one');
assert.deepEqual(on.none, [1], 'no dot on: the one for the slide on show is turned on');
assert.deepEqual(on.one, [2], 'a row with one dot on is left as found');
assert.deepEqual(on.unknown, [0, 1], 'a carousel that does not say which slide shows is left as found');
console.log('capture-swiper-one-dot: ok');
