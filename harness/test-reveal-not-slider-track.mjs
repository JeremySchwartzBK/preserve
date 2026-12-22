// The strip a slideshow library slides its pictures along is not an entrance. A row that plays by itself takes a step
// every second or two; scrolled past by the entrance recorder, each step read as the strip "sliding in", and the copy,
// which runs such slideshows with a script of ours, was given a second hand on the same strip (five of the six on
// Tote Label's page; its picture row that plays by itself stood still; Shopify round 4, 2026-12-22). A part beside it
// that does slide in when scrolled to is still recorded. Usage: node test-reveal-not-slider-track.mjs
import http from 'node:http';
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch, sleep } = await import('./lib.mjs');
const { scrollReveals } = await import('./capture.mjs');

const live = `<!doctype html><style>body{margin:0}.gap{height:1500px}.swiper{overflow:hidden;width:630px;height:200px}.swiper-wrapper{display:flex;transform:translate3d(-210px,0,0);transition:transform .5s ease}.swiper-slide{flex:none;width:210px;height:200px;background:#c63}
#real{width:300px;height:200px;background:#2a8;opacity:0;transform:translateY(30px);transition:opacity .5s,transform .5s}#real.in{opacity:1;transform:none}</style>
<div class="gap"></div><div class="swiper"><div class="swiper-wrapper" id="track">${'<div class="swiper-slide"></div>'.repeat(8)}</div></div><div id="real"></div><div class="gap"></div>
<script>var t=document.getElementById('track'),i=1;setInterval(function(){i=i%5+1;t.style.transform='translate3d('+(-210*i)+'px,0,0)'},700);
var r=document.getElementById('real');new IntersectionObserver(function(es){if(es[0].isIntersecting)r.className='in'},{threshold:.2}).observe(r);</script>`;
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(live); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const browser = await launch();
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  await page.goto(`http://127.0.0.1:${srv.address().port}/`, { waitUntil: 'load' }); await sleep(500);
  await scrollReveals(page);
  const got = await page.evaluate(() => [...document.querySelectorAll('[data-pv-reveal]')].map((e) => e.id));
  assert.ok(!got.includes('track'), `the slideshow's strip is not kept as an entrance (${got})`);
  assert.ok(got.includes('real'), `the part that slides in is (${got})`);
  console.log('reveal not slider track: ok');
} finally { await browser.close(); srv.close(); }
