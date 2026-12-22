// An entrance that takes longer than the recorder waits (a picture easing out of a slight zoom over 8.5 seconds as
// its section comes in) is still an entrance: it was read part way, read again further on, and dropped as "not
// shown for good", so the copy's picture stood still (Tenn Travel, Shopify working set, 2026-12-22). Not on Squarespace until a site check.
// Usage: node test-reveal-long.mjs
import http from 'node:http';
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch, sleep } = await import('./lib.mjs');
const { scrollReveals } = await import('./capture.mjs');

const live = `<!doctype html><style>body{margin:0}.gap{height:1400px}.box{height:400px;overflow:hidden}
.zoom{height:400px;background:linear-gradient(#246,#8ac);transform:scale(1.1);transition:transform 8.5s linear}.on .zoom{transform:none}</style>
<div class="gap"></div><div class="box" id="once"><div class="zoom" id="z1"></div></div>
<div class="gap"></div><div class="gap"></div>
<script>var io=new IntersectionObserver(function(es){es.forEach(function(x){if(x.isIntersecting)x.target.classList.add('on')})},{threshold:.2});
io.observe(once);</script>`;
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(live); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const browser = await launch();
try {
  for (const off of [false, true]) {
    process.env.PRESERVE_OFF = off ? 'longReveals' : '';
    const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
    await page.goto(`http://127.0.0.1:${srv.address().port}/`, { waitUntil: 'load' }); await sleep(800);
    await scrollReveals(page);
    const got = await page.evaluate(() => [...document.querySelectorAll('[data-pv-reveal]')].map((e) => [e.id, JSON.parse(e.getAttribute('data-pv-reveal')).a[0].d]));
    if (off) assert.deepEqual(got, [], 'rule off: as before, dropped: ' + JSON.stringify(got));
    else assert.deepEqual(got, [['z1', 8500]], 'the long zoom is kept with its length: ' + JSON.stringify(got));
    await page.close();
  }
  console.log('reveal long: ok');
} finally { await browser.close(); srv.close(); }
