// A slideshow that takes its outgoing slide out of the page for a moment (Squarespace's full-screen slideshow, Ela House
// on phones, 2026-11-28): putting the recorded gallery back on its first slide must bring that slide back too, or the
// copy is saved with a slide missing and shows an empty box.
// Usage: node test-capture-gallery-home.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { recordGalleries } from './capture.mjs';

const px = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="#a86"/></svg>');
const html = `<!doctype html><body style="margin:0"><section class="page-section gallery-section" style="height:400px">
<div class="gallery-fullscreen-slideshow" style="position:relative;width:600px;height:400px"><div class="gallery-fullscreen-slideshow-list">
${[0, 1, 2].map((j) => `<figure class="gallery-fullscreen-slideshow-item" data-n="${j}" data-active="${j ? 'false' : 'true'}" style="position:absolute;inset:0;margin:0;visibility:${j ? 'hidden' : 'visible'}"><img src="${px}" style="width:100%;height:100%"></figure>`).join('')}
</div></div></section><script>
var list = document.querySelector('.gallery-fullscreen-slideshow-list');
setInterval(function () {
  var figs = list.querySelectorAll('figure'), cur = figs[0], next = figs[1];
  cur.setAttribute('data-active', 'false'); cur.style.visibility = 'hidden';
  next.setAttribute('data-active', 'true'); next.style.visibility = 'visible';
  cur.remove(); setTimeout(function () { list.appendChild(cur); }, 400);
}, 1000);
</script></body>`;

const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
await page.setContent(html); await page.waitForTimeout(500);
const out = await recordGalleries(page, { watchMs: 6000, maxSteps: 12, maxMs: 30000 });
const g = out.find((r) => r.how === 'timer');
assert.ok(g, 'recorded as playing by itself: ' + JSON.stringify(out));
// Wait for a moment with a slide out of the page, then put the gallery home.
for (let t = 0; t < 100 && (await page.evaluate(() => document.querySelectorAll('figure').length)) === 3; t++) await page.waitForTimeout(20);
const res = await page.evaluate((id) => { const before = document.querySelectorAll('figure').length; window.__pvHome[id](); return { before, after: document.querySelectorAll('figure').length, shown: [...document.querySelectorAll('figure')].filter((f) => f.getAttribute('data-active') === 'true').length }; }, g.id);
assert.equal(res.before, 2, 'a slide was out of the page');
assert.equal(res.after, 3, 'every slide is back');
assert.equal(res.shown, 1, 'one slide shown, as on the first step');
await browser.close();
console.log('gallery home: ok');
