// A Swiper row that does not play by itself is saved on the slide the site opens on (capture.mjs snapshotDom,
// swiperFirstSlide): our recorders step it and press its dots, and Gensler's hero, a looping row with no timer, was
// left on its third slide, so every copy opened there while the live page stays on its first (custom-built sites,
// round 9, 2026-12-25). One that plays by itself, and every row with the rule off, is saved where it stands.
// Made-up page with a stand-in Swiper. Usage: node test-capture-swiper-first-slide.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { snapshotDom } from './capture.mjs';
const html = (auto) => `<!doctype html><body style="margin:0"><div class="swiper swiper-initialized" id="a"><div class="swiper-wrapper">${[0, 1, 2, 3].map((j) => `<div class="swiper-slide">${j}</div>`).join('')}</div></div>
<script>var el = document.getElementById('a'); el.swiper = { params: { effect: 'slide', speed: 500, loop: true, slidesPerView: 1, spaceBetween: 0, autoplay: ${auto ? '{ enabled: true, delay: 5000 }' : 'false'} }, realIndex: 2, calls: [],
  slideToLoop: function (i, ms) { this.calls.push(['loop', i, ms]); this.realIndex = i; }, slideTo: function (i, ms) { this.calls.push(['to', i, ms]); this.realIndex = i; }, update: function () {} };</script></body>`;
const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
try {
  const saved = async (auto, on) => { const page = await browser.newPage(); await page.setContent(html(auto));
    await page.evaluate(`(() => { ${on ? 'window.__pvSwiperFirst = 1;' : ''} (${snapshotDom})(); })()`);
    const r = await page.evaluate(() => ({ at: document.getElementById('a').swiper.realIndex, calls: document.getElementById('a').swiper.calls })); await page.close(); return r; };
  assert.deepEqual(await saved(false, true), { at: 0, calls: [['loop', 0, 0]] }, 'a row with no timer goes back to its first slide, at once');
  assert.deepEqual((await saved(true, true)).at, 2, 'one that plays by itself is saved where it stands');
  assert.deepEqual((await saved(false, false)).at, 2, 'the rule off: saved where it stands');
  console.log('capture swiper first slide: ok');
} finally { await browser.close(); }
