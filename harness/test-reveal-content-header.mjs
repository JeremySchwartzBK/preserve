// A <header> inside the page's content is a heading block, not the site's header. The scroll entrance recorder left
// out everything inside any <header>, meant for the site's own (it has its stand-in), and a theme that writes each
// section's heading as <header class="..."> had all their fade-ins passed over: the headings were simply there in
// the copy (Kidznbaby, Shopify round 4, 2026-12-22). The site's header, outside the content, is still left alone.
// Not on Squarespace until a site check. Usage: node test-reveal-content-header.mjs
import http from 'node:http';
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch, sleep } = await import('./lib.mjs');
const { scrollReveals } = await import('./capture.mjs');

const live = `<!doctype html><style>body{margin:0;font:20px sans-serif}.gap{height:1400px}
.in-view{opacity:0;transform:translateY(30px);transition:opacity .5s,transform .5s}.in-view.on{opacity:1;transform:none}header{padding:20px}</style>
<header id="site"><div class="in-view" id="h0">Shop name</div></header>
<main><div class="gap"></div><article><header class="in-view" id="h1"><h2>Best sellers</h2></header><div style="height:300px"></div></article>
<div class="gap"></div><section><header id="h2w"><h2 class="in-view" id="h2">Our story</h2></header><div style="height:300px"></div></section><div class="gap"></div></main>
<script>var io=new IntersectionObserver(function(es){es.forEach(function(x){if(x.isIntersecting){io.unobserve(x.target);x.target.classList.add('on')}})},{threshold:.2});
[].forEach.call(document.querySelectorAll('.in-view'),function(e){io.observe(e)});</script>`;
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(live); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const browser = await launch();
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  await page.goto(`http://127.0.0.1:${srv.address().port}/`, { waitUntil: 'load' }); await sleep(800);
  await scrollReveals(page);
  const got = await page.evaluate(() => [...document.querySelectorAll('[data-pv-reveal]')].map((e) => e.id).sort());
  assert.deepEqual(got, ['h1', 'h2'], 'a heading block written as <header>, and a heading inside one, keep their entrances; the site header is left alone: ' + JSON.stringify(got));
  console.log('reveal content header: ok');
} finally { await browser.close(); srv.close(); }
