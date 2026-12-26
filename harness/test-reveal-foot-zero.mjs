// A part a script brings in frame by frame (no animation the browser lists), set off a few pixels before its top
// reaches the window's foot, far below the first screen. Read alone, its start came out a hair below 0, which the copy
// takes for an opening: it was simply there (Archtober's first row of event cards, Webflow thread, 2026-12-26). Below
// the first screen such a start is the window's foot (capture.mjs scrollReveals, PRESERVE_OFF=revealFootZero).
// Usage: node test-reveal-foot-zero.mjs
import http from 'node:http';
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'any';
const { launch, sleep } = await import('./lib.mjs');
const { scrollReveals } = await import('./capture.mjs');

const live = `<!doctype html><style>body{margin:0}.gap{height:1600px}.card{height:200px;margin:20px;background:#36c;opacity:0}</style>
<div class="gap"></div><div class="card" id="c"></div><div class="gap"></div>
<script>new IntersectionObserver(function(es){es.forEach(function(x){if(!x.isIntersecting||x.target.__go)return;var e=x.target;e.__go=1;var t0=performance.now();
(function f(){var p=Math.min(1,(performance.now()-t0)/700);e.style.opacity=String(p);if(p<1)requestAnimationFrame(f)})()})},{threshold:0,rootMargin:'0px 0px 20px 0px'}).observe(document.getElementById('c'));</script>`;
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(live); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const browser = await launch();
const f = async (off) => {
  if (off) process.env.PRESERVE_OFF = 'revealFootZero'; else delete process.env.PRESERVE_OFF;
  const page = await browser.newPage({ viewport: { width: 400, height: 800 } });
  await page.goto(`http://127.0.0.1:${srv.address().port}/`, { waitUntil: 'load' }); await sleep(300);
  await scrollReveals(page);
  const r = JSON.parse(await page.evaluate(() => document.getElementById('c').getAttribute('data-pv-reveal')) || 'null');
  await page.close();
  assert.ok(r, 'the card is kept as an entrance');
  return r.f;
};
try {
  const on = await f(false), off = await f(true);
  if (process.env.DBG) console.log(on, off);
  assert.ok(on >= 0, 'its start is the window foot or above: ' + on);
  assert.ok(off < 0, 'switched off, its start is read as below the foot: ' + off);
  console.log('reveal foot zero: ok');
} finally { delete process.env.PRESERVE_OFF; await browser.close(); srv.close(); }
process.exit(0);
