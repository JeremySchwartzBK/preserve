// A part that looks shown all along and still plays an entrance as it is scrolled to: a product picture that fades in
// from nothing when it comes into the window, its start pose existing only inside the animation (Penny Skateboards'
// product pictures, 2026-12-12; the copy showed them at once and the entrance check held it). The recorder takes up a
// part on which a run-once animation starts inside the window while it scrolls. A spinner that turns for ever and a
// colour pulse that changes nothing about how the part shows are not entrances. A look-alike further down whose
// entrance was spent before the scan is given the same record. Usage: node test-reveal-late.mjs
import http from 'node:http';
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
import { scrollReveals } from './capture.mjs';
import { REVEAL_SCRIPT } from './build.mjs';

const live = `<!doctype html><style>body{margin:0}.gap{height:1500px}
.pic{display:inline-block;width:300px;height:300px;background:#2a8}.pic.in{animation:fade-in .5s both}@keyframes fade-in{from{opacity:0}to{opacity:1}}
#spin{width:40px;height:40px;background:#888}#spin.in{animation:turn 1s linear infinite}@keyframes turn{to{transform:rotate(360deg)}}
#pulse{width:200px;height:40px;background:#ccc}#pulse.in{animation:pulse .6s}@keyframes pulse{from{background-color:#f00}to{background-color:#ccc}}</style>
<div class="gap"></div><div class="pic" id="p1"></div><div class="pic" id="p2"></div><div id="spin"></div><div id="pulse"></div><div class="gap"></div><div class="pic in" id="p3"></div><div class="gap"></div>
<script>var io=new IntersectionObserver(function(es){es.forEach(function(x){if(!x.isIntersecting)return;io.unobserve(x.target);var d=x.target.id==='p2'?150:0;setTimeout(function(){x.target.classList.add('in')},d)})},{threshold:.2});
['p1','p2','spin','pulse'].forEach(function(i){io.observe(document.getElementById(i))});</script>`;
let copy = '';
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(q.url === '/copy' ? copy : live); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const base = `http://127.0.0.1:${srv.address().port}`;
const browser = await launch();
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  await page.goto(base + '/', { waitUntil: 'load' }); await sleep(1000);
  const n = await scrollReveals(page);
  const got = Object.fromEntries(await page.evaluate(() => [...document.querySelectorAll('[data-pv-reveal]')].map((e) => [e.id, JSON.parse(e.getAttribute('data-pv-reveal'))])));
  assert.deepEqual(Object.keys(got).sort(), ['p1', 'p2', 'p3'], `the pictures are kept, the spinner and the colour pulse are not (got ${n}: ${Object.keys(got)})`);
  // A picture whose entrance was spent before the scan (it came in when the page was scrolled earlier) gets the record of its look-alikes.
  assert.ok(got.p3.a[0].d === 500 && got.p3.st === 0 && got.p3.f === got.p1.f, 'the spent one comes in like the others: ' + JSON.stringify(got.p3).slice(0, 200));
  const a = got.p1.a[0];
  assert.ok(a.d === 500 && +a.k[0].opacity === 0 && +a.k[a.k.length - 1].opacity === 1, 'the fade as the browser ran it: ' + JSON.stringify(a));
  assert.ok(got.p1.f > 0 && got.p1.f < 0.6, 'it starts once the picture is a little way into the window: ' + got.p1.f);
  assert.ok(got.p2.st >= 80 && got.p2.st <= 300, 'the second one starts a moment after the first: ' + got.p2.st);
  assert.equal(await page.evaluate(() => document.querySelectorAll('[data-preserve-rv]').length), 0, 'no working marks are left');
  // The copy: saved shown, the site's code gone; our script holds each picture back and fades it in where live did.
  const html = await page.evaluate(() => { document.querySelectorAll('script').forEach((s) => s.remove()); return document.documentElement.outerHTML; });
  copy = '<!doctype html>' + html.replace('</body>', REVEAL_SCRIPT + '</body>');
  const c = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  await c.goto(base + '/copy', { waitUntil: 'load' }); await sleep(200);
  const op = () => c.evaluate(() => +getComputedStyle(document.getElementById('p1')).opacity);
  await c.mouse.move(600, 400);
  for (let y = 0; y < 900; y += 100) { await c.mouse.wheel(0, 100); await sleep(60); }
  await sleep(100); const mid = await op(); await sleep(900); const end = await op();
  assert.ok(mid < 0.9, 'still fading in just after it comes into the window: ' + mid);
  assert.equal(end, 1, 'shown once the fade is over');
  console.log('reveal late: ok');
} finally { await browser.close(); srv.close(); }
process.exit(0);
