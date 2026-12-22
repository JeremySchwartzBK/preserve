// A part whose entrance starts just as its top comes into the window, from a pose that holds it lower (a footer that
// slides up from a fifth of its height below): measured where it is drawn at that moment it reads as still out of
// sight, and the recorder passed it by; the copy's footer was simply there (Escale Designs, Shopify working set,
// 2026-12-22). It is judged where it is laid out. Other platforms for now. Usage: node test-reveal-late-shifted.mjs
import assert from 'node:assert/strict';
import http from 'node:http';
const was = process.env.PRESERVE_PLATFORM; process.env.PRESERVE_PLATFORM = 'shopify';
const { launch, sleep } = await import('./lib.mjs');
const { scrollReveals } = await import('./capture.mjs');
const live = `<!doctype html><style>body{margin:0}.gap{height:1600px}
#foot{height:400px;background:#234;visibility:hidden}#foot.in{visibility:visible;animation:up .6s both}@keyframes up{from{opacity:0;transform:translate3d(0,30%,0)}to{opacity:1;transform:none}}</style>
<div class="gap"></div><div id="foot"></div>
<script>addEventListener('scroll',function(){var f=document.getElementById('foot');if(!f.classList.contains('in')&&f.offsetTop-scrollY<innerHeight-10)f.classList.add('in')})</script>`;
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(live); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const browser = await launch();
try {
  const run = async () => { const page = await browser.newPage({ viewport: { width: 1200, height: 800 } }); await page.goto(`http://127.0.0.1:${srv.address().port}/`, { waitUntil: 'load' }); await sleep(500);
    await scrollReveals(page); const rec = await page.evaluate(() => document.getElementById('foot').getAttribute('data-pv-reveal')); await page.close(); return rec && JSON.parse(rec); };
  const got = await run();
  assert.ok(got, 'the footer that slides up is kept');
  assert.ok(got.a[0].d === 600 && +got.a[0].k[0].opacity === 0, 'with the slide the browser ran: ' + JSON.stringify(got).slice(0, 200));
  assert.ok(got.f > -0.05 && got.f < 0.2, 'starting as its top comes into the window: ' + got.f);
  process.env.PRESERVE_OFF = 'revealLaidTop';
  assert.equal(await run(), null, 'measured where it is drawn, it was passed by');
  delete process.env.PRESERVE_OFF;
  console.log('reveal late shifted: ok');
} finally { await browser.close(); srv.close(); if (was == null) delete process.env.PRESERVE_PLATFORM; else process.env.PRESERVE_PLATFORM = was; }
