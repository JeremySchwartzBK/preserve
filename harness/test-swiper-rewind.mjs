// A row the site lets run round at its ends without repeating its slides (Swiper's "rewind") does so in the copy:
// capture.mjs snapshotDom saves it (rw), build.mjs SLIDER_SCRIPT goes from the last slide to the first on "next" and
// from the first to the last on "previous", and leaves both arrows alive. mwcivil.com's projects, seven slides that
// fade: "previous" on the first slide went to the last on the live page and did nothing in the copy (fourth Webflow
// clean test, 2026-12-26). PRESERVE_OFF=swiperRewind (capture), window.__pvNoSwRewind (copy). Made-up page.
// Usage: node test-swiper-rewind.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { snapshotDom } from './capture.mjs';
import { SLIDER_SCRIPT } from './build.mjs';

const html = `<!doctype html><body style="margin:0"><style>.head{display:flex;gap:8px;padding:10px}.head a{display:block;width:32px;height:32px;background:#333}
.swiper{overflow:hidden;width:600px}.swiper-wrapper{display:flex}.swiper-slide{flex:0 0 600px;height:100px;background:#9ab}</style>
<section style="width:600px;margin:0 60px"><div class="head"><a class="prev" role="button" href="#"></a><a class="next" role="button" href="#"></a></div>
<div class="swiper swiper-initialized" id="a"><div class="swiper-wrapper">${[...Array(5)].map((_, j) => `<div class="swiper-slide">${j + 1}</div>`).join('')}</div></div></section>
<script>document.getElementById('a').swiper = { params: { effect: 'slide', speed: 100, loop: false, rewind: true, slidesPerView: 1, spaceBetween: 0 },
  originalParams: { slidesPerView: 1, spaceBetween: 0 }, navigation: { nextEl: document.querySelector('.next'), prevEl: document.querySelector('.prev') } };</script></body>`;
const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
const run = async (capOn, copyOn) => {
  const page = await browser.newPage({ viewport: { width: 900, height: 600 } }); await page.setContent(html);
  await page.evaluate(`(() => { window.__pvSwiperNote = 1; ${capOn ? 'window.__pvSwRewind = 1;' : ''} (${snapshotDom})(); })()`);
  const cfg = await page.evaluate(() => JSON.parse(document.getElementById('a').getAttribute('data-pv-swiper')));
  await page.setContent((await page.content()).replace(/<script>[\s\S]*?<\/script>/, '').replace('</body>', (copyOn ? '' : '<script>window.__pvNoSwRewind=1</script>') + SLIDER_SCRIPT + '</body>'));
  await page.waitForTimeout(300);
  const at = () => page.evaluate(() => { const w = document.querySelector('#a .swiper-wrapper'); return Math.round(-new DOMMatrix(getComputedStyle(w).transform).m41 / 600 * 100) / 100 + 0; });
  const press = async (sel) => { const q = await (await page.$(sel)).boundingBox(); await page.mouse.click(q.x + q.width / 2, q.y + q.height / 2); await page.waitForTimeout(450); };
  const dead = (sel) => page.evaluate((sel) => document.querySelector(sel).classList.contains('swiper-button-disabled'), sel);
  return { page, cfg, at, press, dead };
};
try {
  {
    const { page, cfg, at, press, dead } = await run(true, true);
    assert.equal(cfg.rw, 1, 'the setting is saved: ' + JSON.stringify(cfg));
    assert.equal(await dead('.prev'), false, '"previous" is alive on the first slide');
    await press('.prev'); assert.equal(await at(), 4, '"previous" on the first slide goes to the last');
    assert.equal(await dead('.next'), false, '"next" is alive on the last slide');
    await press('.next'); assert.equal(await at(), 0, '"next" on the last slide goes to the first');
    await press('.next'); assert.equal(await at(), 1, 'and on from there as ever');
    await page.close();
  }
  {
    const { page, cfg, at, press } = await run(true, false);
    assert.equal(cfg.rw, 1);
    await press('.prev'); assert.equal(await at(), 0, 'switched off in the copy: "previous" on the first slide stays');
    await page.close();
  }
  {
    const { page, cfg } = await run(false, true);
    assert.equal(cfg.rw, undefined, 'switched off at capture: nothing is saved');
    await page.close();
  }
  console.log('swiper rewind: ok');
} finally { await browser.close(); }
process.exit(0);
