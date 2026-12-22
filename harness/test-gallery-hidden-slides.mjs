// A slider that writes "hidden" on every slide but the one shown (Webflow's does, on the slide itself) had its next
// slide brought into view still hidden: the copy's arrow emptied the slideshow, and the check said "next does
// nothing" (wepropel.org's hero, 2026-12-22). A slide the player brings into view is shown; one it parks is hidden again.
// Usage: PRESERVE_PLATFORM=webflow node test-gallery-hidden-slides.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
process.env.PRESERVE_PLATFORM = 'webflow';
const { recordGalleries } = await import('./capture.mjs');
const { GALLERY_SCRIPT } = await import('./build.mjs');

const html = `<!doctype html><body style="margin:0;font:16px sans-serif"><div style="height:60px"></div>
<div class="hero_slider w-slider" style="position:relative;width:800px;height:300px">
<div class="w-slider-mask" style="overflow:hidden;height:300px;white-space:nowrap;position:relative">
${['#246', '#a52', '#583'].map((c, j) => `<div class="w-slide" style="display:inline-block;vertical-align:top;width:100%;height:100%;white-space:normal;background:${c};transform:translateX(0px);opacity:1;${j ? 'visibility:hidden;' : ''}"${j ? ' aria-hidden="true"' : ''}><h2 style="color:#fff;margin:40px">Slide ${j + 1}</h2></div>`).join('')}
</div><div class="w-slider-arrow-left" role="button" tabindex="0" aria-label="previous slide" style="position:absolute;left:0;bottom:0;width:40px;height:40px;background:#fff">&lt;</div>
<div class="w-slider-arrow-right" role="button" tabindex="0" aria-label="next slide" style="position:absolute;left:50px;bottom:0;width:40px;height:40px;background:#fff">&gt;</div></div>
<script id="owner">
var i = 0, s = [].slice.call(document.querySelectorAll('.w-slide'));
function go(n) { var was = i; i = (n + 3) % 3; s.forEach(function (e, j) { e.style.transition = 'transform 300ms ease'; e.style.transform = 'translateX(' + (-800 * i) + 'px)'; if (j === i) { e.style.visibility = ''; e.removeAttribute('aria-hidden'); } });
  setTimeout(function () { s.forEach(function (e, j) { if (j !== i) { e.style.visibility = 'hidden'; e.setAttribute('aria-hidden', 'true'); } }); }, 320); }
document.querySelector('.w-slider-arrow-right').onclick = function () { go(i + 1); };
document.querySelector('.w-slider-arrow-left').onclick = function () { go(i - 1); };
</script></body>`;

const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
try {
  const page = await browser.newPage({ viewport: { width: 900, height: 500 } });
  await page.setContent(html); await page.waitForTimeout(300);
  const out = await recordGalleries(page, { watchMs: 2000, maxSteps: 6, maxMs: 30000 });
  assert.ok(Array.isArray(out) && out.some((r) => r.steps >= 2 && r.strip), 'the slider is recorded as a row of slides: ' + JSON.stringify(out));
  const saved = await page.evaluate(() => { document.getElementById('owner').remove(); return document.body.outerHTML; });
  const copy = await browser.newPage({ viewport: { width: 900, height: 500 } });
  await copy.setContent(`<!doctype html><html>${saved.replace('</body>', GALLERY_SCRIPT + '</body>')}</html>`); await copy.waitForTimeout(300);
  // What a visitor sees in the slider: the slide in view that is not hidden.
  const shown = () => copy.evaluate(() => [...document.querySelectorAll('.w-slide')].map((e, j) => { const r = e.getBoundingClientRect(); return r.left > -10 && r.left < 400 && getComputedStyle(e).visibility === 'visible' ? j + 1 : 0; }).filter(Boolean).join(','));
  const hidden = () => copy.evaluate(() => [...document.querySelectorAll('.w-slide')].filter((e) => e.style.visibility === 'hidden').length);
  assert.equal(await shown(), '1', 'the copy opens on the first slide');
  for (const want of ['2', '3', '1']) {
    await copy.click('.w-slider-arrow-right'); await copy.waitForTimeout(900);
    assert.equal(await shown(), want, `"next" shows slide ${want}`);
    assert.equal(await hidden(), 2, 'the slides out of view are hidden again, as on the site');
  }
  await copy.click('.w-slider-arrow-left'); await copy.waitForTimeout(900);
  assert.equal(await shown(), '3', '"previous" shows the slide before');
  console.log('ok: slides the site hides are shown when the copy brings them in');
} finally { await browser.close(); }
process.exit(0);
