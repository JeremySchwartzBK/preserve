// A card waiting unseen whose start pose the site writes only as its entrance begins (Webflow interactions on
// Adsecura's phone cards: opacity 0 at rest, then y 100 px and a rise to 0 as the fade runs). The first frame the
// entrance recorder had was the look noted before, with no move, and the next was already 80 px on its way, so the
// copy's card stood at rest and dropped 81 px in its first frame (Webflow thread, 2026-12-26). The start move is taken
// from the line through the next two frames (capture.mjs scrollReveals, PRESERVE_OFF=revealPoseLate).
// Usage: node test-reveal-pose-late.mjs
import http from 'node:http';
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'any';
const { launch, sleep } = await import('./lib.mjs');
const { scrollReveals } = await import('./capture.mjs');

const live = `<!doctype html><style>body{margin:0}.gap{height:1600px}.card{height:200px;margin:20px;background:#36c;opacity:0}</style>
<div class="gap"></div><div class="card" id="c"></div><div class="gap"></div>
<script>new IntersectionObserver(function(es){es.forEach(function(x){if(!x.isIntersecting||x.target.__go)return;var e=x.target;e.__go=1;var t0=performance.now();
(function f(){var p=Math.min(1,(performance.now()-t0)/900);e.style.transform='translateY('+(100*(1-p)).toFixed(2)+'px)';e.style.opacity=String(p);if(p<1)requestAnimationFrame(f)})()})},{threshold:0}).observe(document.getElementById('c'));</script>`;
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(live); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const browser = await launch();
const first = async (off) => {
  if (off) process.env.PRESERVE_OFF = 'revealPoseLate'; else delete process.env.PRESERVE_OFF;
  const page = await browser.newPage({ viewport: { width: 400, height: 800 } });
  await page.goto(`http://127.0.0.1:${srv.address().port}/`, { waitUntil: 'load' }); await sleep(300);
  await scrollReveals(page);
  const r = JSON.parse(await page.evaluate(() => document.getElementById('c').getAttribute('data-pv-reveal')) || 'null');
  await page.close();
  assert.ok(r, 'the card is kept as an entrance');
  const k = r.a[0].k, y = (t) => { const m = /matrix\(([^)]*)\)/.exec(t || ''); return m ? +m[1].split(',')[5] : 0; };
  return { y0: y(k[0].transform), y1: y(k[1].transform), n: k.length };
};
try {
  const on = await first(false);
  assert.ok(on.y0 > 85 && on.y0 < 115, 'the entrance starts about 100 px low: ' + JSON.stringify(on));
  const off = await first(true);
  assert.ok(off.y0 === 0 && off.y1 > 20, 'switched off, it starts at rest and drops: ' + JSON.stringify(off));
  console.log('reveal pose late: ok');
} finally { await browser.close(); srv.close(); }
process.exit(0);
