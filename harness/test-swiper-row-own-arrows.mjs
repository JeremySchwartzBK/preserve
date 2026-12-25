// A Swiper that scrolls by the browser itself (cssMode) and was recorded as a row, arrows and all, is played by the row
// player alone. The Swiper player binds to every Swiper it finds: it took the arrows' presses first and moved
// nothing, so the arrows of Primitive Skate's reviews row did nothing in the copy (Shopify working set, 2026-12-24).
// Usage: node test-swiper-row-own-arrows.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
const { SLIDER_SCRIPT } = await import('./build.mjs');
const { SCROLLER_SCRIPT } = await import('./scrollers.mjs');
const page = (off) => `<!doctype html><style>body{margin:0}.swiper{width:600px;position:relative}.swiper-wrapper{display:flex;overflow-x:auto;scroll-snap-type:x mandatory}
.swiper-slide{flex:0 0 200px;height:120px;scroll-snap-align:start;background:#ccd;border-right:2px solid #fff;box-sizing:border-box}</style><body>
<section><div class="swiper swiper-initialized swiper-css-mode"><div class="swiper-wrapper" data-pv-scr='{"id":0}'>${Array.from({ length: 9 }, (_, i) => `<div class="swiper-slide">${i}</div>`).join('')}</div></div>
<button type="button" aria-label="Slideshow previous button" data-pv-scr-by="0:n:-1">&lt;</button><button type="button" id="n" aria-label="Slideshow next button" data-pv-scr-by="0:n:1">&gt;</button></section>
${off ? '<script>window.__pvNoRowsOwn=1</scr' + 'ipt>' : ''}${SLIDER_SCRIPT}${SCROLLER_SCRIPT}</body>`;
const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
try {
  const run = async (off) => { const p = await browser.newPage({ viewport: { width: 900, height: 400 } }); await p.setContent(page(off)); await p.waitForTimeout(300);
    await p.click('#n'); await p.waitForTimeout(900); const x = await p.evaluate(() => document.querySelector('.swiper-wrapper').scrollLeft); await p.close(); return x; };
  assert.ok(await run(false) >= 150, 'the arrow scrolls the row by a card');
  assert.equal(await run(true), 0, 'switched off, the Swiper player takes the press and nothing moves');
  console.log('swiper row own arrows: ok');
} finally { await browser.close(); }
