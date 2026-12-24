// A Swiper in its "CSS mode": the browser scrolls the row, and the row recorder has it and its arrows as a row the
// browser scrolls. Marked as a Swiper as well, the copy slid it a second way, by a transform (Primitive Skate's
// reviews row, Shopify working set, 2026-12-24). The save leaves the Swiper mark off such a row.
// Made-up page. Usage: node test-capture-swiper-native-row.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { snapshotDom } from './capture.mjs';
const html = (css, scr) => `<!doctype html><body style="margin:0"><style>.swiper{overflow:hidden;width:600px}.swiper-wrapper{display:flex;overflow:auto}.swiper-slide{flex:0 0 190px;margin-right:15px;height:100px;background:#9ab}</style>
<button id="p" ${scr ? 'data-pv-scr-by="0:n:-1"' : ''}>Previous</button><button id="n" ${scr ? 'data-pv-scr-by="0:n:1"' : ''}>Next</button>
<div class="swiper swiper-initialized" id="a"><div class="swiper-wrapper" ${scr ? `data-pv-scr='{"id":0}'` : ''}>${[1, 2, 3, 4, 5, 6].map((j) => `<div class="swiper-slide">${j}</div>`).join('')}</div></div>
<script>document.getElementById('a').swiper = { params: { cssMode: ${css}, effect: 'slide', speed: 100, loop: false, slidesPerView: 3, spaceBetween: 15 }, navigation: { nextEl: document.getElementById('n'), prevEl: document.getElementById('p') } };</script></body>`;
const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
try {
  const marked = async (css, scr, on) => { const page = await browser.newPage(); await page.setContent(html(css, scr));
    await page.evaluate(`(() => { ${on ? 'window.__pvNativeRow = 1;' : ''} (${snapshotDom})(); })()`);
    const r = await page.evaluate(() => [document.getElementById('a').hasAttribute('data-pv-swiper'), document.getElementById('n').hasAttribute('data-pv-swiper-next'), document.querySelector('.swiper-wrapper').hasAttribute('data-pv-scr')]); await page.close(); return r; };
  assert.deepEqual(await marked(true, true, true), [false, false, true], 'a row the browser scrolls and the row recorder has is not a Swiper of ours as well');
  assert.deepEqual((await marked(true, true, false)).slice(0, 1), [true], 'the rule off: marked both ways');
  assert.deepEqual((await marked(false, true, true)).slice(0, 1), [true], 'an ordinary Swiper keeps its mark');
  assert.deepEqual((await marked(true, false, true)).slice(0, 1), [true], 'and so does a CSS-mode one the row recorder did not take');
  console.log('capture swiper native row: ok');
} finally { await browser.close(); }
