// A row the site moves several slides at a press (Swiper's slidesPerGroup, set per window width in its breakpoints)
// moves by as many in the copy: capture.mjs snapshotDom saves the count beside each width's settings, build.mjs
// SLIDER_SCRIPT steps by it at an arrow. Uptut's training cards show four and move four at a press on a wide window,
// two and two on a narrow one; the copy moved one card at a time (Webflow held-back set, 2026-12-25).
// PRESERVE_OFF=swiperGroups (capture), window.__pvNoSwGroup (copy). Made-up page. Usage: node test-swiper-groups.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { snapshotDom } from './capture.mjs';
import { SLIDER_SCRIPT } from './build.mjs';

const html = `<!doctype html><body style="margin:0"><style>.head{display:flex;gap:8px;padding:10px}.head a{display:block;width:32px;height:32px;background:#333}
.swiper{overflow:hidden;width:600px}.swiper-wrapper{display:flex}.swiper-slide{flex:0 0 190px;margin-right:15px;height:100px;background:#9ab}</style>
<section style="width:600px;margin:0 60px"><div class="head"><a class="prev" role="button" href="#"></a><a class="next" role="button" href="#"></a></div>
<div class="swiper swiper-initialized" id="a"><div class="swiper-wrapper">${[...Array(12)].map((_, j) => `<div class="swiper-slide">${j + 1}</div>`).join('')}</div></div></section>
<script>document.getElementById('a').swiper = { params: { effect: 'slide', speed: 100, loop: false, slidesPerView: 3, slidesPerGroup: 3, spaceBetween: 15,
  breakpoints: { 0: { slidesPerView: 1, slidesPerGroup: 1, spaceBetween: 15 }, 500: { slidesPerView: 2, slidesPerGroup: 2, spaceBetween: 15 }, 800: { slidesPerView: 3, slidesPerGroup: 3, spaceBetween: 15 } } },
  originalParams: { slidesPerView: 1, slidesPerGroup: 1, spaceBetween: 15 }, navigation: { nextEl: document.querySelector('.next'), prevEl: document.querySelector('.prev') } };</script></body>`;
const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
const run = async (capOn, copyOn) => {
  const page = await browser.newPage({ viewport: { width: 900, height: 600 } }); await page.setContent(html);
  await page.evaluate(`(() => { window.__pvSwiperNote = 1; ${capOn ? 'window.__pvSwGroup = 1;' : ''} (${snapshotDom})(); })()`);
  const cfg = await page.evaluate(() => JSON.parse(document.getElementById('a').getAttribute('data-pv-swiper')));
  await page.setContent((await page.content()).replace(/<script>[\s\S]*?<\/script>/, '').replace('</body>', (copyOn ? '' : '<script>window.__pvNoSwGroup=1</script>') + SLIDER_SCRIPT + '</body>'));
  await page.waitForTimeout(300);
  // How many steps the row has gone along: its shift over the width one slide takes when spv of them show in 600 px.
  const at = (spv = 3) => page.evaluate((spv) => { const w = document.querySelector('#a .swiper-wrapper'); const x = new DOMMatrix(getComputedStyle(w).transform).m41; return Math.round(-x / ((600 + 15) / spv) * 100) / 100 + 0; }, spv);
  const press = async (sel) => { const q = await (await page.$(sel)).boundingBox(); await page.mouse.click(q.x + q.width / 2, q.y + q.height / 2); await page.waitForTimeout(450); };
  return { page, cfg, at, press };
};
{
  const { page, cfg, at, press } = await run(true, true);
  assert.equal(cfg.spg, 3, 'the count as the page stands is saved: ' + JSON.stringify(cfg));
  assert.deepEqual([cfg.bp.base[2], cfg.bp.at.map((x) => x[3])], [1, [1, 2, 3]], 'and the count at each width: ' + JSON.stringify(cfg.bp));
  await press('.next'); assert.equal(await at(), 3, 'one press of "next" moves three slides on a wide window');
  await press('.next'); assert.equal(await at(), 6);
  await press('.prev'); assert.equal(await at(), 3, '"previous" moves three back');
  await press('.prev'); assert.equal(await at(), 0);
  await page.setViewportSize({ width: 700, height: 600 }); await page.waitForTimeout(400);
  await press('.next'); assert.equal(await at(2), 2, 'two on a narrower window, as the site set it');
  await page.close();
}
{
  const { page, at, press } = await run(true, false);
  await press('.next'); assert.equal(await at(), 1, 'switched off in the copy: one slide at a press, as before');
  await page.close();
}
{
  const { page, cfg } = await run(false, true);
  assert.ok(cfg.spg == null && cfg.bp.base.length === 2 && cfg.bp.at.every((x) => x.length === 3), 'switched off in capture: nothing new is saved: ' + JSON.stringify(cfg));
  await page.close();
}
await browser.close();
console.log('swiper groups: ok');
process.exit(0);
