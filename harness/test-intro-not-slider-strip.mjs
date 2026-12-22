// The strip a slideshow library slides its pictures along is not an opening animation. A row that plays by itself
// took its first step while the page opened; the step read as the strip's opening and was kept for the reveal script,
// and the copy, which runs such slideshows with a script of ours, was given a second hand on the same strip (five of
// the six on Tote Label's page; its picture row that plays by itself stood still; Shopify round 4, 2026-12-22).
// (The strip here sits a hair off the page's plane, as a slideshow's does: its place reads back from the browser the
// way the record wrote it.) A heading that fades in as the page opens is still kept. Usage: node test-intro-not-slider-strip.mjs
import http from 'node:http';
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch } = await import('./lib.mjs');
const { INTRO_INIT, markIntros } = await import('./capture.mjs');

const live = `<!doctype html><style>body{margin:0;font:30px sans-serif}h1{animation:in 1s .2s both}@keyframes in{from{opacity:0;transform:translateY(30px)}}
.swiper{overflow:hidden;width:633px;height:200px}.swiper-wrapper{display:flex;gap:1px;transform:translate3d(0px,0px,1px);transition:transform .5s ease}.swiper-slide{flex:none;width:210px;height:200px;background:#c63}</style>
<h1 id="h">Hello</h1><div class="swiper"><div class="swiper-wrapper" id="strip">${'<div class="swiper-slide"></div>'.repeat(8)}</div></div>
<script>var t=document.getElementById('strip'),i=0;function step(){i=(i+1)%5;t.style.transform='translate3d('+(-211*i)+'px,0px,1px)'}setTimeout(function(){step();setInterval(step,6000)},700);</script>`;
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(live); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const browser = await launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 } });
  await ctx.addInitScript(INTRO_INIT);
  const page = await ctx.newPage();
  await page.goto(`http://127.0.0.1:${srv.address().port}/`, { waitUntil: 'load' });
  await markIntros(page);
  const got = await page.evaluate(() => [...document.querySelectorAll('[data-pv-reveal]')].map((e) => e.id));
  assert.ok(got.includes('h'), `the heading's opening is kept (${got})`);
  assert.ok(!got.includes('strip'), `the slideshow's strip is not (${got})`);
  console.log('intro not slider strip: ok');
} finally { await browser.close(); srv.close(); }
