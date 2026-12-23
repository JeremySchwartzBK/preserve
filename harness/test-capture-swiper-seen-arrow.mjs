// A row whose arrows as handed to Swiper have no box at all (hidden inside the row), while the pair visitors press
// sits in the heading above and passes the press on (a recommendations add-on). The capture marked the hidden pair,
// the shown arrow was only a recorded press, and in the copy "next" stopped working after a swipe (Alias Mae's
// "Recommended for you" on a phone, Shopify reruns, 2026-12-22). The mark moves to the shown arrow of the same name.
// Made-up page. Usage: node test-capture-swiper-seen-arrow.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { snapshotDom } from './capture.mjs';
import { SLIDER_SCRIPT } from './build.mjs';

const html = `<!doctype html><body style="margin:0"><style>.nav{display:flex;gap:8px;padding:10px}.car__next,.car__prev{width:32px;height:32px;background:#333;cursor:pointer}.inside{display:none}
.swiper{overflow:hidden;width:600px}.swiper-wrapper{display:flex}.swiper-slide{flex:0 0 190px;margin-right:15px;height:100px;background:#9ab}</style>
<section style="width:600px;margin:0 60px"><header class="nav"><div class="car__prev" role="button" aria-label="Previous slide" id="p"></div><div class="car__next" role="button" aria-label="Next slide" id="n"></div></header>
<div class="car"><div class="inside"><div class="car__prev" role="button" aria-label="Previous slide" id="hp"></div></div>
<div class="swiper swiper-initialized" id="a"><div class="swiper-wrapper">${[1, 2, 3, 4, 5, 6].map((j) => `<div class="swiper-slide">${j}</div>`).join('')}</div></div>
<div class="inside"><div class="car__next" role="button" aria-label="Next slide" id="hn"></div></div></div></section>
<script>document.getElementById('a').swiper = { params: { effect: 'slide', speed: 100, loop: false, slidesPerView: 3, spaceBetween: 15 }, navigation: { nextEl: document.getElementById('hn'), prevEl: document.getElementById('hp') } };</script></body>`;
const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
const marks = async (on) => {
  const page = await browser.newPage({ viewport: { width: 900, height: 400 } }); await page.setContent(html);
  await page.evaluate(`(() => { ${on ? 'window.__pvSeenArrow = 1;' : ''} (${snapshotDom})(); })()`);
  const got = await page.evaluate(() => Object.fromEntries(['n', 'p', 'hn', 'hp'].map((i) => [i, document.getElementById(i).getAttribute('data-pv-swiper-next') ?? document.getElementById(i).getAttribute('data-pv-swiper-prev')])));
  return { page, got };
};
const off = await marks(false);
assert.deepEqual([off.got.n, off.got.hn], [null, '0'], 'without it the hidden arrow keeps the mark: ' + JSON.stringify(off.got)); await off.page.close();
const { page, got } = await marks(true);
assert.deepEqual(got, { n: '0', p: '0', hn: null, hp: null }, 'the shown pair carries the marks: ' + JSON.stringify(got));
await page.setContent((await page.content()).replace(/<script>[\s\S]*?<\/script>/, '').replace('</body>', SLIDER_SCRIPT + '</body>'));
await page.waitForTimeout(300);
const first = () => page.evaluate(() => Math.round(document.querySelector('.swiper-slide').getBoundingClientRect().left));
const press = async (id) => { const q = await (await page.$('#' + id)).boundingBox(); await page.mouse.click(q.x + q.width / 2, q.y + q.height / 2); await page.waitForTimeout(400); };
const x0 = await first(); await press('n'); const x1 = await first(); await press('n'); const x2 = await first();
assert.ok(x1 < x0 - 100 && x2 < x1 - 100, 'each press on the shown "next" moves the row on: ' + [x0, x1, x2]);
await press('p'); assert.equal(await first(), x1, '"previous" steps back');
await browser.close();
console.log('capture-swiper-seen-arrow: ok');
process.exit(0);
