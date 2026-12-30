// A Swiper carousel whose slides the site sizes itself ("auto" slides per view, saved as spv null) keeps those widths
// under our stand-in, and moves on by where each slide sits. Katapult's portfolio row (Webflow round 1, 2026-12-10):
// sized by the stand-in before its pictures were in, every slide came out 62 px wide.
// Usage: node test-swiper-auto.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { SLIDER_SCRIPT } from './build.mjs';

const sw = (id, spv, cls) => `<div class="swiper swiper-initialized ${cls}" data-pv-swiper='${JSON.stringify({ id, effect: 'slide', speed: 0, loop: false, autoplay: 0, autoHeight: false, spv, gap: 20 })}'>
<div class="swiper-wrapper">${[0, 1, 2, 3, 4].map((i) => `<div class="swiper-slide" style="margin-right:20px">${i}</div>`).join('')}</div><div class="swiper-button-next"></div></div>`;
const page = `<!doctype html><html><head><style>body{margin:0}.swiper{width:700px;overflow:hidden}.swiper-wrapper{display:flex}
.swiper-slide{flex:0 0 auto;height:60px;background:#ccc}.own .swiper-slide{width:300px}.own .swiper-slide:nth-child(2){width:200px}
.swiper-button-next{width:40px;height:20px;background:#000}</style></head><body>${sw(0, null, 'own')}${sw(1, 2, 'two')}${SLIDER_SCRIPT}</body></html>`;
const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
const p = await browser.newPage({ viewport: { width: 1000, height: 600 } });
await p.setContent(page); await p.waitForTimeout(300);
const look = (c) => p.evaluate((c) => { const s = document.querySelector('.' + c); return [[...s.querySelectorAll('.swiper-slide')].map((e) => e.offsetWidth), new DOMMatrix(getComputedStyle(s.querySelector('.swiper-wrapper')).transform).m41]; }, c);
assert.deepEqual(await look('own'), [[300, 200, 300, 300, 300], 0], 'slides the site sizes keep their widths');
assert.deepEqual((await look('two'))[0], [340, 340, 340, 340, 340], 'a carousel set to two slides a view is still laid out two to a view');
await p.locator('.own .swiper-button-next').click(); await p.waitForTimeout(200);
assert.equal((await look('own'))[1], -320, '"next" moves on by the first slide and its gap');
await p.locator('.own .swiper-button-next').click(); await p.waitForTimeout(200);
assert.equal((await look('own'))[1], -540, 'then by the second, narrower one');
await p.locator('.own .swiper-button-next').click(); await p.waitForTimeout(200);
assert.equal((await look('own'))[1], -780, 'and stops when the last slide\'s far edge reaches the row\'s');
assert.ok(await p.evaluate(() => document.querySelector('.own .swiper-button-next').classList.contains('swiper-button-disabled')), '"next" goes off there');
// A row that plays by itself and was saved with its "back" arrow greyed (Robags' hero, 2026-12-30): the arrow comes on as
// the row moves off its first slide. One saved with neither greyed (it goes round) never greys them.
const plays = (cls, off) => sw(cls, 1, cls).replace('"autoplay":0', '"autoplay":60000').replace('<div class="swiper-button-next">', `<div class="swiper-button-prev${off ? ' swiper-button-disabled' : ''}"></div><div class="swiper-button-next">`);
await p.setContent(page.replace('<body>', '<body>' + plays('ends', true) + plays('round', false))); await p.waitForTimeout(300);
const greyed = (c) => p.evaluate((c) => ['prev', 'next'].map((w) => document.querySelector(`.${c} .swiper-button-${w}`).classList.contains('swiper-button-disabled')), c);
assert.deepEqual([await greyed('ends'), await greyed('round')], [[true, false], [false, false]], 'as saved');
for (const c of ['ends', 'round']) await p.locator(`.${c} .swiper-button-next`).click(); await p.waitForTimeout(200);
assert.deepEqual(await greyed('ends'), [false, false], 'off the first slide "back" is on');
for (let i = 0; i < 3; i++) for (const c of ['ends', 'round']) await p.locator(`.${c} .swiper-button-next`).click(); await p.waitForTimeout(200);
assert.deepEqual([await greyed('ends'), await greyed('round')], [[false, true], [false, false]], 'at the last slide "next" goes off, but not in the row that goes round');
await browser.close();
console.log('swiper-auto: ok');
