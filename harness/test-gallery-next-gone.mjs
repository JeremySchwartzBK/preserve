// Webflow's slider takes "next" off the page (display: none) at the last slide. check.mjs drags before it presses
// "next": the drag ended on the last slide, nothing could be pressed, and it read as "next does nothing" (AI Fringe's
// quotes, 2026-12-10). A next that is gone is now treated like a greyed-out one: step back with "previous" first.
// Usage: PRESERVE_PLATFORM=webflow node test-gallery-next-gone.mjs
import assert from 'node:assert/strict';
import http from 'node:http';
import { chromium } from 'playwright';
process.env.PRESERVE_PLATFORM = 'webflow';
const { probeGalleries } = await import('./check.mjs');

const colors = ['#c33', '#36c'];
const page = `<!doctype html><body style="margin:0"><div style="height:100px"></div>
<section><div class="w-slider" style="width:800px;height:300px;position:relative">
 <div class="w-slider-mask" style="overflow:hidden;width:800px;height:300px;white-space:nowrap;font-size:0">
 ${colors.map((c) => `<div class="w-slide" style="display:inline-block;width:800px;height:300px;background:${c};transition:transform .2s"><img src="data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==" style="width:200px;height:200px"><img src="data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==" style="width:200px;height:200px"></div>`).join('')}
 </div>
 <div class="w-slider-arrow-left" role="button" aria-label="previous slide" style="position:absolute;left:0;top:0;width:60px;height:300px;display:none"></div>
 <div class="w-slider-arrow-right" role="button" aria-label="next slide" style="position:absolute;right:0;top:0;width:60px;height:300px"></div>
</div></section><div style="height:1500px"></div><script>
var at = 0, s = document.querySelectorAll('.w-slide'), pv = document.querySelector('.w-slider-arrow-left'), nx = document.querySelector('.w-slider-arrow-right');
function go(p) { at = Math.max(0, Math.min(1, p)); s.forEach(function (e) { e.style.transform = 'translateX(' + (-800 * at) + 'px)'; });
  pv.style.display = at === 0 ? 'none' : 'block'; nx.style.display = at === 1 ? 'none' : 'block'; }
nx.onclick = function () { go(at + 1); }; pv.onclick = function () { go(at - 1); };
var x0; document.querySelector('.w-slider-mask').onpointerdown = function (e) { x0 = e.clientX; }; onpointerup = function (e) { if (x0 != null && x0 - e.clientX > 50) go(at + 1); x0 = null; };
</script></body>`;
const server = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(page); }).listen(0);
const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
try {
  const [g] = await probeGalleries(browser, `http://127.0.0.1:${server.address().port}/`, 'desktop');
  assert.ok(g && g.arrow, 'the slider and its next arrow are found');
  assert.equal(g.drag, 'pass', 'the drag moves the slider to its last slide');
  assert.equal(g.next, 'pass', 'next works once the slider is stepped back from its last slide');
  console.log('gallery-next-gone: ok');
} finally { await browser.close(); server.close(); }
