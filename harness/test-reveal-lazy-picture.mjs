// A picture that slides in on scroll is recorded even when the browser has not fetched it yet. Site builders mark
// pictures down the page loading="lazy" with no size written on them: until the page is scrolled near, such a
// picture measures 0 by 0, was passed over as too small to be an entrance, and was simply there in the copy
// (Branchspace's cubes beside "Plan the future"; the commonest reason Webflow copies were held, 2026-12-22).
// Usage: node test-reveal-lazy-picture.mjs
import http from 'node:http';
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
import { scrollReveals } from './capture.mjs';

const live = `<!doctype html><style>body{margin:0}.gap{height:9000px}</style>
<div class="gap"></div><div style="height:300px"><img id="cube" loading="lazy" src="/cube.svg" style="transform:translate3d(200%,0,0)"></div><div class="gap"></div>
<script>var f=document.getElementById('cube'),go=0;
new IntersectionObserver(function(es){es.forEach(function(x){if(!x.isIntersecting||go)return;go=1;var t0=performance.now();(function s(){var p=Math.min(1,(performance.now()-t0)/600),e=1-Math.pow(1-p,3);f.style.transform='translate3d('+(200*(1-e))+'%,0,0)';if(p<1)requestAnimationFrame(s)})()})}).observe(f.parentElement);</script>`;
const srv = http.createServer((q, r) => { // (Slow to arrive, and far down: a browser that fetches it early still has not got it when the watch begins.)
  if (q.url === '/cube.svg') return setTimeout(() => { r.writeHead(200, { 'content-type': 'image/svg+xml' }); r.end('<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120"><rect width="120" height="120" fill="#0bc"/></svg>'); }, 1500);
  r.writeHead(200, { 'content-type': 'text/html' }); r.end(live); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const browser = await launch();
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  await page.goto(`http://127.0.0.1:${srv.address().port}/`, { waitUntil: 'load' }); await sleep(300);
  const before = await page.evaluate(() => { const e = document.getElementById('cube'); return [e.complete, e.getBoundingClientRect().width]; });
  assert.ok(!before[0] && before[1] < 8, 'the picture has not been fetched and has no size yet: ' + before);
  const n = await scrollReveals(page);
  const got = await page.evaluate(() => { const e = document.getElementById('cube'); return e.hasAttribute('data-pv-reveal') ? JSON.parse(e.getAttribute('data-pv-reveal')) : null; });
  assert.ok(got && got.a && got.a[0] && got.a[0].k.length >= 3, `its slide-in is recorded (${n}): ` + JSON.stringify(got).slice(0, 300));
  const k = got.a[0].k;
  assert.ok(/240/.test(k[0].transform) && /, 0, 0\)$/.test(k[k.length - 1].transform) && got.a[0].d > 300 && !k.some((f) => f.width), 'from two widths off to its place, not the picture arriving: ' + JSON.stringify(got.a[0]).slice(0, 400));
  console.log('reveal lazy picture: ok');
} finally { await browser.close(); srv.close(); }
process.exit(0);
