// A slideshow on a timer whose every change comes in two stages (the new slide is shown, and most of a second
// later the old one and the dots are set): while timing it, the capture took the two stages as two changes, so a
// slideshow that rests many seconds on each slide was timed at a second and a half, its half-way state was kept as a
// slide of its own, and the copy rested three seconds on one slide and eleven on the other (Premiata's hero, fifteen
// seconds a slide on the live store; Shopify working set, 2026-12-23). Stages within a second and a half are one
// change, and with one change seen the watch goes on to the next, so the real rest is measured. Made-up page.
// Usage: node test-gallery-staged-watch.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { chromium } = await import('playwright');
const { recordGalleries } = await import('./capture.mjs');

const px = (c) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="600" height="300"><rect width="600" height="300" fill="${c}"/></svg>`);
const html = `<!doctype html><style>
.gallery-slideshow{position:relative;width:600px;height:300px}
.gallery-slideshow-item{position:absolute;inset:0;margin:0;visibility:hidden}.gallery-slideshow-item[data-active=true]{visibility:visible}
.src{display:block;width:100%;height:100%}
</style><body style="margin:0"><section class="page-section" data-section-id="s1" style="height:400px"><div class="gallery-slideshow"><div class="gallery-slideshow-list">
${[0, 1, 2].map((j) => `<figure class="gallery-slideshow-item" data-n="${j}" data-active="${j === 0}" data-was="false"><img class="src" src="${px(['#a33', '#3a3', '#33a'][j])}"></figure>`).join('')}
</div></div></section>
<script id="owner">(function(){var it=[].slice.call(document.querySelectorAll('.gallery-slideshow-item')),cur=0;
setInterval(function(){var a=it[cur],b=it[cur=(cur+1)%3];b.setAttribute('data-active','true');a.setAttribute('data-was','true');
setTimeout(function(){a.setAttribute('data-active','false');a.setAttribute('data-was','false')},700)},7000)})();</script></body>`;

const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
try {
  const page = await browser.newPage({ viewport: { width: 900, height: 500 } });
  await page.setContent(html); await page.waitForTimeout(300);
  const out = await recordGalleries(page, { watchMs: 9000, maxSteps: 12, maxMs: 60000 });
  const g = await page.evaluate(() => { const e = document.querySelector('[data-pv-gal]'); return e ? JSON.parse(e.getAttribute('data-pv-gal')) : null; });
  assert.ok(g, 'the slideshow is recorded: ' + JSON.stringify(out));
  const off = (process.env.PRESERVE_OFF || '').split(',').includes('galleryStagedWatch');
  if (off) { assert.ok(g.auto < 3000, 'switched off: the two stages are timed as two changes: ' + g.auto); console.log('gallery staged watch: off'); process.exit(0); }
  assert.ok(g.auto >= 6000 && g.auto <= 8500, 'the rest between two changes is the slideshow\'s own seven seconds: ' + g.auto);
  assert.equal(g.steps.length, 3, 'three slides, no half-way state among them: ' + JSON.stringify(out));
  assert.ok((g.dt || []).every((d) => d >= 5500 && d <= 9000), 'and each rests about as long: ' + JSON.stringify(g.dt));
  console.log('gallery staged watch: ok', g.auto, JSON.stringify(g.dt));
} finally { await browser.close(); }
process.exit(0);
