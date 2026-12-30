// A slideshow that plays by itself and can't be dragged never reads as "drags", even when its next step lands during
// the drag (Takamo, Dec 8: a fading slideshow held the copy as "dragging does nothing" because the live page's own step
// fell inside the drag). check.mjs drags such a slideshow twice and counts the drag only when both agree.
// Usage: node test-gallery-autoplay-drag.mjs
import assert from 'node:assert/strict';
import http from 'node:http';
import { chromium } from 'playwright';
import { probeGalleries } from './check.mjs';

const EVERY = +(process.env.EVERY || 2300);
const colors = ['#c33', '#36c', '#3a3', '#c93'];
const page = (every, drags) => `<!doctype html><body style="margin:0"><div style="height:100px"></div>
<div class="sqs-gallery-block-slideshow" style="position:relative;width:700px;height:400px">
${colors.map((c, j) => `<div class="slide${j ? '' : ' sqs-active-slide'}" style="position:absolute;inset:0;background:${c};opacity:${j ? 0 : 1};transition:opacity .3s"></div>`).join('')}
</div><div style="height:1500px"></div><script>
var i = 0, s = document.querySelectorAll('.slide');
setInterval(function () { s[i].style.opacity = 0; s[i].classList.remove('sqs-active-slide'); i = (i + 1) % s.length; s[i].style.opacity = 1; s[i].classList.add('sqs-active-slide'); }, ${every});
${drags ? "var x0; document.querySelector('.sqs-gallery-block-slideshow').onpointerdown = function (e) { x0 = e.clientX; }; onpointerup = function (e) { if (x0 != null && x0 - e.clientX > 50) { s[i].style.opacity = 0; s[i].classList.remove('sqs-active-slide'); i = (i + 1) % s.length; s[i].style.opacity = 1; s[i].classList.add('sqs-active-slide'); } x0 = null; };" : ''}
</script></body>`;
const server = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(q.url === '/busy' ? page(3000, false).replace('var i = 0,', "addEventListener('mousemove', function () { var t = Date.now(); while (Date.now() - t < 130); }); var i = 0,") : q.url === '/drags' ? page(5000, true) : q.url === '/slow' ? page(12000, false).replace('class="sqs-gallery-block-slideshow"', 'class="sqs-gallery-block-slideshow" data-pv-gal=\'{"id":0,"auto":12000,"dt":[12000,12000,12000,12000]}\'') : page(EVERY, false)); }).listen(0);
const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
try {
  const seen = [];
  for (let k = 0; k < 3; k++) {
    const [g] = await probeGalleries(browser, `http://127.0.0.1:${server.address().port}/`, 'desktop');
    assert.ok(g, 'the slideshow is found'); assert.ok(g.autoplay, 'it plays by itself');
    seen.push(g.drag);
  }
  console.log('drag results', seen.join(', '));
  assert.ok(!seen.includes('pass'), 'a slideshow that cannot be dragged never reads as dragging');
  // A page slow under the pointer: the drag lasts longer than the look with no drag, and the slideshow's own step falls
  // into the drag alone (PRESERVE_OFF=dragTimedLonger).
  const [b] = await probeGalleries(browser, `http://127.0.0.1:${server.address().port}/busy`, 'desktop');
  assert.ok(b.autoplay, 'the slow page plays by itself'); console.log('slow under the pointer:', b.drag);
  assert.notEqual(b.drag, 'pass', 'a step that falls into a long drag is not a drag');
  // One that does drag still reads as dragging.
  const [d] = await probeGalleries(browser, `http://127.0.0.1:${server.address().port}/drags`, 'desktop');
  assert.equal(d.drag, 'pass', 'a slideshow that plays by itself and drags still reads as dragging');
  // One of our own slideshows in the copy that holds each slide 12 s is watched for that long, and plays by itself
  // (Lucid Motors' hero, 15 s a slide, custom-built sites round 12, 2026-12-27; PRESERVE_OFF=galWatchLongest).
  const [w] = await probeGalleries(browser, `http://127.0.0.1:${server.address().port}/slow`, 'desktop', { isCopy: true });
  assert.ok(w && w.autoplay, 'a slow slideshow of ours plays by itself: ' + JSON.stringify(w));
  console.log('ok');
} finally { await browser.close(); server.close(); }
