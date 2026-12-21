// A looping Swiper carousel saved the way Swiper 11 keeps its loop (no copies of slides: the slides themselves moved
// round, so the saved row reads 2, 3, 0, 1) plays forward round the loop in the copy, the way it does live. Before, the
// copy took the saved order as the order of the slides: from the slide at the end of the row the next one was back at
// its start, so the row slid backwards across every slide (eatminniebird's Will Myers hero, the third press of "next",
// 2026-12-21). A speed the site wrote as text ("500") is a number all the same: added to the autoplay delay as text it
// set the timer to 4,500,500 ms, so the hero never moved on by itself.
// The row is put back in order when the copy is built (build.mjs loopInOrder), then played (SLIDER_SCRIPT).
// Usage: node test-swiper-loop-order.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import * as cheerio from 'cheerio';
import { SLIDER_SCRIPT, loopInOrder } from './build.mjs';

const order = [2, 3, 0, 1];
const cfg = { id: 0, effect: 'slide', speed: '200', loop: true, autoplay: 400, autoHeight: false, spv: 1, gap: 0 };
const PAGE = `<!doctype html><style>body{margin:0}.swiper{position:relative;width:400px;overflow:hidden}.swiper-button-next,.swiper-button-prev{position:absolute;top:40px;width:20px;height:20px;z-index:5}#next{right:0}#prev{left:0}.swiper-wrapper{display:flex}.swiper-slide{flex:0 0 auto;width:400px;height:100px}</style>
<div class="swiper swiper-initialized swiper-horizontal" data-pv-swiper='${JSON.stringify(cfg)}'><div class="swiper-wrapper" style="transform:translate3d(-800px,0,0)">
${order.map((k, i) => `<div class="swiper-slide${i === 2 ? ' swiper-slide-active' : ''}" data-swiper-slide-index="${k}"><b id="t${k}">s${k}</b></div>`).join('')}
</div><div class="swiper-pagination">${[0, 1, 2, 3].map((k) => `<span class="swiper-pagination-bullet${k === 0 ? ' swiper-pagination-bullet-active' : ''}"></span>`).join('')}</div>
<div class="swiper-button-next" id="next"></div><div class="swiper-button-prev" id="prev"></div></div>`;

const built = (html) => { const $ = cheerio.load(html); assert.equal(loopInOrder($), 1, 'the looping row is put in order'); return $.html(); };
const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
const page = await browser.newPage({ viewport: { width: 600, height: 300 } });
// Slide on show: the one whose box sits in the row's window, read from where it is drawn.
const shown = () => page.evaluate(() => { const box = document.querySelector('.swiper').getBoundingClientRect(); const s = [...document.querySelectorAll('.swiper-slide')].find((e) => Math.abs(e.getBoundingClientRect().left - box.left) < 2); return s && s.textContent; });
const x = () => page.evaluate(() => new DOMMatrix(getComputedStyle(document.querySelector('.swiper-wrapper')).transform).m41);

// Autoplay: the timer is the delay plus the move (400 + 200 ms), not 400 followed by "200" as text.
await page.setContent(built(PAGE) + SLIDER_SCRIPT);
assert.equal(await shown(), 's0', 'opens on the first slide');
await page.waitForTimeout(1500);
assert.notEqual(await shown(), 's0', 'moves on by itself');

// Pressed round the whole loop: every move goes forward, the row never runs backwards across the slides.
await page.setContent(built(PAGE.replace('"autoplay":400', '"autoplay":0')) + SLIDER_SCRIPT);
const seen = [await shown()];
for (let k = 0; k < 5; k++) {
  const x0 = await x();
  await page.click('#next', { force: true });
  await page.waitForTimeout(60);
  assert.ok(await x() < x0, `press ${k + 1} of next moves the row forward (${x0} -> ${await x()})`);
  await page.waitForTimeout(400);
  seen.push(await shown());
}
assert.deepEqual(seen, ['s0', 's1', 's2', 's3', 's0', 's1'], 'next walks the slides in their own order: ' + seen.join(' '));
const dot = () => page.evaluate(() => [...document.querySelectorAll('.swiper-pagination-bullet')].findIndex((d) => d.classList.contains('swiper-pagination-bullet-active')));
assert.equal(await dot(), 1, 'the lit dot follows');
for (let k = 0; k < 2; k++) {
  const x0 = await x();
  await page.click('#prev', { force: true });
  await page.waitForTimeout(60);
  assert.ok(await x() > x0, 'prev moves the row back');
  await page.waitForTimeout(400);
}
assert.equal(await shown(), 's3', 'prev from the first slide comes round to the last');
assert.equal(await page.locator('.swiper-slide [id]').count(), 4, 'ids only on the slides themselves, not on the loop\'s copies of them');
await browser.close();
console.log('swiper-loop-order: ok');
