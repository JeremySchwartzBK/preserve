// A Swiper row shows as many slides, with as much space between them, as the site set it up to at each window width
// (Swiper's "breakpoints"). The capture notes them (data-pv-swiper "bp") and our stand-in follows them: Half Baked
// Harvest's collection cards stood five across at 1024 wide where the live page shows four ("differs at other
// widths", Shopify round 3, 2026-12-11). Usage: node test-swiper-breakpoints.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { SLIDER_SCRIPT } from './build.mjs';
import { snapshotDom } from './capture.mjs';

const slides = Array.from({ length: 8 }, (_, i) => `<div class="swiper-slide" style="margin-right:20px">${i + 1}</div>`).join('');
const HEAD = `<!doctype html><style>body{margin:0}.swiper{position:relative;overflow:hidden}.swiper-wrapper{display:flex}.swiper-slide{flex:0 0 auto;height:200px;background:#ccd}</style>`;
const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
try {
  // What the capture notes, from a Swiper as it stands in the page.
  const live = await browser.newPage({ viewport: { width: 1300, height: 600 } });
  await live.setContent(`${HEAD}<div class="swiper swiper-initialized swiper-horizontal"><div class="swiper-wrapper">${slides}</div></div>`);
  await live.evaluate(() => { window.__pvSwiperNote = 1; document.querySelector('.swiper').swiper = { params: { effect: 'slide', speed: 0, loop: false, slidesPerView: 5, spaceBetween: 20, breakpoints: { 750: { slidesPerView: 4 }, 1200: { slidesPerView: 5, spaceBetween: 20 }, '@1.5': { slidesPerView: 9 } } }, originalParams: { slidesPerView: 2, spaceBetween: 10 }, navigation: {} }; });
  await live.evaluate(snapshotDom);
  const cfg = JSON.parse(await live.evaluate(() => document.querySelector('.swiper').getAttribute('data-pv-swiper')));
  assert.deepEqual(cfg.bp, { base: [2, 10], at: [[750, 4, '-'], [1200, 5, 20]] }, 'the widths the site set up are noted');
  // The space written as text is the number Swiper takes it for (Mini Mad Things' cards, 2026-12-29).
  const asText = (on) => live.evaluate(`(() => { window.__pvSwGapText = ${on}; const e = document.querySelector('.swiper'); e.removeAttribute('data-pv-swiper'); e.swiper = { params: { effect: 'slide', speed: 0, slidesPerView: 3.5, spaceBetween: '20', breakpoints: { 768: { slidesPerView: 3.5, spaceBetween: '20px' } } }, originalParams: { slidesPerView: 1, spaceBetween: '8' } }; (${snapshotDom})(); const c = JSON.parse(e.getAttribute('data-pv-swiper')); return [c.gap, c.bp]; })()`);
  assert.deepEqual(await asText(1), [20, { base: [1, 8], at: [[768, 3.5, 20]] }], 'a space written as text');
  assert.deepEqual(await asText(0), [null, { base: [1, 0], at: [[768, 3.5, '-']] }], 'without the rule it was lost');
  await live.close();
  // What the copy does with them.
  const page = await browser.newPage({ viewport: { width: 1300, height: 600 } });
  await page.setContent(`${HEAD}<div class="swiper swiper-initialized swiper-horizontal" data-pv-swiper='${JSON.stringify(cfg)}'><div class="swiper-wrapper">${slides}</div></div>${SLIDER_SCRIPT}`);
  const look = () => page.evaluate(() => { const s = document.querySelector('.swiper-slide'); return [Math.round(s.getBoundingClientRect().width), s.style.marginRight]; });
  await page.waitForTimeout(200);
  assert.deepEqual(await look(), [244, '20px'], 'five across at 1300 wide');
  await page.setViewportSize({ width: 1000, height: 600 }); await page.waitForTimeout(400);
  assert.deepEqual(await look(), [243, '10px'], 'four across at 1000 wide, with the space the site set first');
  await page.setViewportSize({ width: 600, height: 600 }); await page.waitForTimeout(400);
  assert.deepEqual(await look(), [295, '10px'], 'two across at 600 wide');
  // Two cards in a row for four stand at its start, not its end (Little Amps, 2026-12-30).
  for (const off of [0, 1]) {
    await page.setContent(`${HEAD}${off ? '<script>window.__pvNoSwFew=1</script>' : ''}<div class="swiper swiper-initialized swiper-horizontal" style="width:560px" data-pv-swiper='{"id":7,"effect":"slide","speed":0,"loop":false,"autoplay":0,"spv":4,"gap":20}'><div class="swiper-wrapper"><div class="swiper-slide" style="margin-right:20px">1</div><div class="swiper-slide" style="margin-right:20px">2</div></div></div>${SLIDER_SCRIPT}`);
    await page.waitForTimeout(150); assert.equal(await page.evaluate(() => Math.round(document.querySelector('.swiper-slide').getBoundingClientRect().left)), off ? 290 : 0, 'a short row, rule off: ' + off);
    if (off) await page.evaluate(() => { delete window.__pvNoSwFew; });
  }
  console.log('swiper breakpoints: ok');
} finally { await browser.close(); }
process.exit(0);
