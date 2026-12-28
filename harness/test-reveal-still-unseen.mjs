// A change that leaves a part as unseen as it was is not its entrance. A row of product cards waiting at nothing is
// given its width by the row's script as the row nears the window, and only afterwards fades in. The width was kept
// as the "entrance" (234 px to 420 px in a frame) and the fade was lost, so Aruwant's lower product row was simply
// there in the copy where the live cards slide in (Shopify working set, 2026-12-25).
// Usage: node test-reveal-still-unseen.mjs
import http from 'node:http';
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch, sleep } = await import('./lib.mjs');
const { scrollReveals } = await import('./capture.mjs');
const live = `<!doctype html><style>body{margin:0}.gap{height:1500px}
#card{width:234px;height:260px;background:#36c;opacity:0}</style>
<div class="gap"></div><div id="card">A product</div><div style="height:900px"></div><div id="wide" style="width:1181px;height:260px;background:#c63;clip-path:inset(0 0 0 0)">A picture</div><div class="gap"></div>
<script>new IntersectionObserver(function(es,o){es.forEach(function(x){if(x.isIntersecting){o.disconnect();x.target.style.width='1180px'}})}).observe(document.getElementById('wide'));
var c=document.getElementById('card'),go=0;
new IntersectionObserver(function(es){es.forEach(function(x){if(!x.isIntersecting||go)return;go=1;c.style.width='420px';
setTimeout(function(){var t0=performance.now();(function s(){var p=Math.min(1,(performance.now()-t0)/600);c.style.opacity=p;c.style.transform='translateY('+(15*(1-p))+'px)';if(p<1)requestAnimationFrame(s)})()},700)})}).observe(c);</script>`;
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(live); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const base = `http://127.0.0.1:${srv.address().port}`;
const browser = await launch();
try {
  const run = async (off, id = '#card') => {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
    await page.goto(base + '/', { waitUntil: 'load' }); await sleep(300);
    await scrollReveals(page);
    const r = await page.evaluate((sel) => { const e = document.querySelector(sel); return e ? JSON.parse(e.getAttribute('data-pv-reveal')) : null; }, `${id}[data-pv-reveal]`);
    await page.close(); delete process.env.PRESERVE_OFF; return r;
  };
  const on = await run();
  assert.ok(on && on.a[0].k.some((f) => f.opacity != null) && +on.a[0].k[on.a[0].k.length - 1].opacity === 1, 'the fade is the entrance kept: ' + JSON.stringify(on).slice(0, 300));
  const off = await run('revealStillUnseen,revealLoopsLeft'); // (revealLoopsLeft alone reads the width step and the fade 700 ms on as one entrance in parts.)
  assert.ok(off && !off.a[0].k.some((f) => f.opacity != null) && off.a[0].k.some((f) => f.width), 'switch off: the width change is kept instead, as before: ' + JSON.stringify(off).slice(0, 300));
  // A width that only settles by a pixel is no entrance at all: replayed, it pinned a picture as wide as the window to
  // the width it was recorded at (Mycurestore, 2026-12-27).
  assert.equal(await run('', '#wide'), null, 'a pixel of width is not kept');
  assert.ok((await run('revealTinyWidth', '#wide'))?.a[0].k.some((f) => f.width === '1181px'), 'switch off: it is, as before');
  console.log('reveal still unseen: ok');
} finally { await browser.close(); srv.close(); }
