// Webflow's own slider (.w-slider) is recorded like any other carousel: its arrows are boxes with a button's role,
// named by side ("w-slider-arrow-right", "next slide"), and its slides (.w-slide) can be words alone. None of our names
// fitted, so Volatus's, Kintsugi Health's and Linker's sliders were recorded as having no way to move and stood still
// in the copy (Webflow round 1, 2026-12-10). The wider names are for every platform but Squarespace.
// Usage: PRESERVE_PLATFORM=webflow node test-capture-webflow-slider.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
process.env.PRESERVE_PLATFORM = 'webflow';
const { recordGalleries } = await import('./capture.mjs');

const html = `<!doctype html><body style="margin:0;font:20px sans-serif"><div style="height:200px"></div>
<div class="intro_slider w-slider" role="region" aria-label="carousel" style="position:relative;width:600px;height:200px">
<div class="w-slider-mask" style="overflow:hidden;height:200px;white-space:nowrap;position:relative">
${['One', 'Two', 'Three'].map((q) => `<div class="w-slide" style="display:inline-block;vertical-align:top;width:100%;height:100%;white-space:normal"><p>${q}</p></div>`).join('')}
</div>
<div class="w-slider-arrow-left" role="button" tabindex="0" aria-label="previous slide" style="position:absolute;left:0;top:80px;width:40px;height:40px;background:#ccc"></div>
<div class="w-slider-arrow-right" role="button" tabindex="0" aria-label="next slide" style="position:absolute;right:0;top:80px;width:40px;height:40px;background:#ccc"></div>
</div><script>
var i = 0, sl = document.querySelectorAll('.w-slide');
function go(n) { i = (n + sl.length) % sl.length; sl.forEach(function (s) { s.style.transform = 'translateX(' + (-600 * i) + 'px)'; s.style.transition = 'transform 100ms'; }); }
document.querySelector('.w-slider-arrow-right').onclick = function () { go(i + 1); };
document.querySelector('.w-slider-arrow-left').onclick = function () { go(i - 1); };
</script></body>`;

const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
await page.setContent(html); await page.waitForTimeout(300);
const out = await recordGalleries(page, { watchMs: 3000, maxSteps: 8, maxMs: 20000 });
const g = Array.isArray(out) && out.find((r) => r.how === 'arrow');
assert.ok(g, 'the slider is recorded as stepped by its arrows: ' + JSON.stringify(out));
assert.ok(g.steps >= 3, `every slide is a step (${g.steps})`);
assert.ok(await page.evaluate(() => !!document.querySelector('.w-slider[data-pv-gal], .w-slider [data-pv-gal]')), 'marked for the copy');
// The slider and the frame inside it are one gallery, not two that would each move the same slides in the copy
// (Volatus: after a drag, "next" did nothing once; second Webflow round).
const marked = await page.evaluate(() => [...document.querySelectorAll('[data-pv-gal]')].map((e) => e.className));
assert.equal(marked.length, 1, 'one gallery is recorded: ' + JSON.stringify(marked));
assert.ok(/w-slider( |$)/.test(marked[0]), 'the slider itself, not the frame inside it: ' + marked[0]);
await browser.close();
console.log('capture-webflow-slider: ok');
