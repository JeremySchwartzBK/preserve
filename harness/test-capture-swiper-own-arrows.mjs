// A row of slides whose arrows the site drives itself, never handing them to Swiper (an add-on's reviews row: buttons
// labelled "Next" and "Previous" beside the slides): the capture marks them for the copy's slider script and notes how
// one looks switched off, so "Previous", off on the first slide with its presses passed through, works once the row
// has moved on. It stayed dead in the copy (2026-12-13). Made-up page. Usage: node test-capture-swiper-own-arrows.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { snapshotDom } from './capture.mjs';
import { SLIDER_SCRIPT } from './build.mjs';

const html = `<!doctype html><body style="margin:0"><style>.arrow{position:absolute;top:40px;width:32px;height:32px;background:#333;cursor:pointer;z-index:2}.off{opacity:0;pointer-events:none}
.swiper{overflow:hidden;width:600px}.swiper-wrapper{display:flex}.swiper-slide{flex:0 0 190px;margin-right:15px;height:100px;background:#9ab}</style>
<div class="outer" style="position:relative;width:600px;margin:0 60px">
<div aria-label="Previous" aria-disabled="true" role="button" class="arrow off" id="p" style="left:-16px"></div>
<div class="inner"><div class="wrap"><div class="swiper swiper-initialized" id="a"><div class="swiper-wrapper">${[1, 2, 3, 4, 5, 6].map((j) => `<div class="swiper-slide">${j}</div>`).join('')}</div></div></div></div>
<div aria-label="Next" aria-disabled="false" role="button" class="arrow" id="n" style="right:-16px"></div></div>
<script>document.getElementById('a').swiper = { params: { effect: 'slide', speed: 100, loop: false, slidesPerView: 3, spaceBetween: 15 }, navigation: {} };</script></body>`;
const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
const page = await browser.newPage({ viewport: { width: 900, height: 400 } }); await page.setContent(html);
await page.evaluate(`(${snapshotDom})()`);
const got = await page.evaluate(() => ({ cfg: JSON.parse(document.getElementById('a').getAttribute('data-pv-swiper')), n: document.getElementById('n').getAttribute('data-pv-swiper-next'), p: document.getElementById('p').getAttribute('data-pv-swiper-prev') }));
assert.equal(got.n, String(got.cfg.id), 'the "Next" button is marked as the row\'s arrow');
assert.equal(got.p, String(got.cfg.id), 'and "Previous"');
assert.deepEqual(got.cfg.off && got.cfg.off['pointer-events'], ['none', 'auto'], 'how a switched-off arrow looks is noted: ' + JSON.stringify(got.cfg));
// The copy's slider script on the same page: real presses, as a visitor makes them.
await page.setContent((await page.content()).replace(/<script>[\s\S]*?<\/script>/, '').replace('</body>', SLIDER_SCRIPT + '</body>'));
await page.waitForTimeout(300);
const first = () => page.evaluate(() => Math.round(document.querySelector('.swiper-slide').getBoundingClientRect().left));
const press = async (id) => { const q = await (await page.$('#' + id)).boundingBox(); await page.mouse.click(q.x + q.width / 2, q.y + q.height / 2); await page.waitForTimeout(500); };
const x0 = await first();
await press('n');
const x1 = await first();
assert.ok(x1 < x0 - 100, '"Next" moves the row on: ' + x0 + ' -> ' + x1);
await press('p');
assert.equal(await first(), x0, '"Previous" brings it back once the row has moved on');
await browser.close();
console.log('capture-swiper-own-arrows: ok');
process.exit(0);
