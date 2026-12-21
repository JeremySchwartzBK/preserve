// A section that holds a row of tabs, each tab with a slider of its own, is not one gallery. Its name said "slider"
// ("section_slider"), the sliders inside were dropped as its inner frames, only the first was stepped, and the tabs,
// being inside a gallery, were never tried as presses: they did nothing in the copy (tailg.at, 2026-12-21).
// The slider that shows is the gallery; the tabs stay outside any gallery.
// Usage: PRESERVE_PLATFORM=webflow node test-capture-sliders-in-tabs.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
process.env.PRESERVE_PLATFORM = 'webflow';
const { recordGalleries } = await import('./capture.mjs');

const slider = (n, hide) => `<div class="pane" style="${hide ? 'display:none' : ''}"><div class="slider_models w-slider" style="position:relative;width:600px;height:200px">
<div class="slider_models-mask w-slider-mask" style="overflow:hidden;height:200px;white-space:nowrap;position:relative">
${['One', 'Two', 'Three'].map((q) => `<div class="w-slide" style="display:inline-block;vertical-align:top;width:100%;height:100%;white-space:normal"><p>${q} ${n}</p></div>`).join('')}
</div>
<div class="w-slider-arrow-left" role="button" tabindex="0" aria-label="previous slide" style="position:absolute;left:0;top:80px;width:40px;height:40px;background:#ccc"></div>
<div class="w-slider-arrow-right" role="button" tabindex="0" aria-label="next slide" style="position:absolute;right:0;top:80px;width:40px;height:40px;background:#ccc"></div>
</div></div>`;
const html = `<!doctype html><body style="margin:0;font:20px sans-serif"><div style="height:100px"></div>
<div id="models" class="section_slider"><div class="conteiner_slider">
<div class="tabs"><a class="tab" role="tab" href="#a">A</a><a class="tab" role="tab" href="#b">B</a></div>
${slider(1, false)}${slider(2, true)}
</div></div><script>
document.querySelectorAll('.w-slider').forEach(function (w) { var i = 0, sl = w.querySelectorAll('.w-slide');
  function go(n) { i = (n + sl.length) % sl.length; sl.forEach(function (s) { s.style.transform = 'translateX(' + (-600 * i) + 'px)'; s.style.transition = 'transform 100ms'; }); }
  w.querySelector('.w-slider-arrow-right').onclick = function () { go(i + 1); }; w.querySelector('.w-slider-arrow-left').onclick = function () { go(i - 1); }; });
</script></body>`;

const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
await page.setContent(html); await page.waitForTimeout(300);
const out = await recordGalleries(page, { watchMs: 3000, maxSteps: 8, maxMs: 20000 });
const marked = await page.evaluate(() => [...document.querySelectorAll('[data-pv-gal]')].map((e) => e.className));
assert.equal(marked.length, 1, 'one gallery is recorded: ' + JSON.stringify(marked) + ' ' + JSON.stringify(out));
assert.ok(/w-slider( |$)/.test(marked[0]), 'the slider that shows, not the section around the tabs: ' + marked[0]);
assert.ok(await page.evaluate(() => !document.querySelector('.tab').closest('[data-pv-gal]')), 'the tabs are outside the gallery');
await browser.close();
console.log('capture-sliders-in-tabs: ok');
