// A row of products with next/previous arrows that a drag pages to its end: check.mjs drags before it presses "next",
// so "next" was greyed out by then, did nothing and read as broken (hello-world-kosa's shop row, gap 118, a false
// "next does nothing" in review). It now steps back with "previous" first; a next that stays greyed out isn't judged.
// Usage: node test-gallery-row-end.mjs
import assert from 'node:assert/strict';
import http from 'node:http';
import { chromium } from 'playwright';
import { probeGalleries } from './check.mjs';

const colors = ['#c33', '#36c', '#3a3', '#c93', '#939', '#399', '#993', '#333'];
const page = (back, kind) => `<!doctype html><body style="margin:0"><div style="height:100px"></div>
<div class="sqs-block" id="block-row"><div class="summary-carousel" style="width:820px;position:relative">
 <div style="text-align:right;height:30px"><span class="summary-carousel-pager-prev ps-disabled" role="button" aria-label="Previous" aria-disabled="true" style="display:inline-block;width:20px;height:20px;background:#999"></span>
 <span class="summary-carousel-pager-next" role="button" aria-label="Next" aria-disabled="false" style="display:inline-block;width:20px;height:20px;background:#000"></span></div>
 <div class="wrap" style="overflow:hidden;width:800px"><div class="track" style="display:flex;transition:transform .2s">
 ${(kind ? ['#c33', '#36c', '#3a3', '#c93', ...Array(12).fill('transparent')] : colors).map((c) => `<div class="slide" style="flex:0 0 200px;height:300px;background:${c}"></div>`).join('')}
 </div></div></div></div><div style="height:1500px"></div><script>
var last = ${kind ? 3 : 1}, at = 0, t = document.querySelector('.track'), pv = document.querySelector('.summary-carousel-pager-prev'), nx = document.querySelector('.summary-carousel-pager-next');
function go(p) { at = Math.max(0, Math.min(last, p)); t.style.transform = 'translateX(' + (-800 * at) + 'px)';
  pv.classList.toggle('ps-disabled', at === 0); pv.setAttribute('aria-disabled', at === 0); nx.classList.toggle('ps-disabled', at === last); nx.setAttribute('aria-disabled', at === last); }
${kind === 'dead' ? '' : 'nx.onclick = function () { go(at + 1); };'} ${back ? 'pv.onclick = function () { go(at - 1); };' : ''}
var x0; document.querySelector('.wrap').onpointerdown = function (e) { x0 = e.clientX; }; onpointerup = function (e) { if (x0 != null && x0 - e.clientX > 50) go(at + 1); x0 = null; };
</script></body>`;
const server = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(page(q.url !== '/noback', q.url.startsWith('/empty') ? 'empty' : q.url.startsWith('/dead') ? 'dead' : '')); }).listen(0);
const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
try {
  const [g] = await probeGalleries(browser, `http://127.0.0.1:${server.address().port}/`, 'desktop');
  assert.ok(g && g.arrow, 'the row and its next arrow are found');
  assert.equal(g.drag, 'pass', 'the drag pages the row');
  assert.equal(g.next, 'pass', 'next works once the row is stepped back from its end');
  // With no working previous arrow, a greyed-out next can't be judged: not called broken.
  const [h] = await probeGalleries(browser, `http://127.0.0.1:${server.address().port}/noback`, 'desktop');
  assert.notEqual(h.next, 'fail', 'a next greyed out at the end of the row is not called broken');
  // A row whose later pages are empty: the drag leaves it on the first empty one, where next shows no change. It is
  // stepped back and pressed from there; one whose next really does nothing still fails.
  const at = `http://127.0.0.1:${server.address().port}/`, one = async (u) => (await probeGalleries(browser, at + u, 'desktop'))[0];
  const [e, d] = await Promise.all([one('empty'), one('dead')]);
  assert.deepEqual([e.drag, e.next], ['pass', 'pass'], 'next is judged from a page that shows something');
  assert.deepEqual([d.drag, d.next], ['pass', 'fail'], 'a next that does nothing is still named');
  process.env.PRESERVE_OFF = 'galNextFromBack';
  assert.equal((await one('empty')).next, 'fail', 'with the step back off it reads as broken');
  console.log('gallery-row-end: ok');
} finally { await browser.close(); server.close(); }
