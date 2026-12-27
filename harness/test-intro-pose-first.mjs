// An opening a site's script plays in two moves: it puts the part at its start pose in one frame, and a moment later
// tweens it in frame by frame from there. Ravetree's phone hero (Webflow interactions): its two pictures were put a
// width to the side at once, then turned and slid in over a second and a half; the one-frame set was taken for an
// opening of its own, the tween after it for a slideshow's next step, and the copy had the pictures simply there
// (custom-built sites, 2026-12-26). The set is the opening's start. With the watcher's poseFirst off it is not.
// Also an opening over before the page's content is ready: the browser draws the page, a late script holds the rest up,
// and three tabs have faded in one after the other by then (Workgroup, Shopify working set, 2026-12-26).
// Usage: node test-intro-pose-first.mjs
import http from 'node:http';
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'any';
const { launch } = await import('./lib.mjs');
const { INTRO_INIT, markIntros } = await import('./capture.mjs');

const live = `<!doctype html><meta name="viewport" content="width=device-width"><style>body{margin:0;font:30px sans-serif}</style>
<div id="b" style="width:200px;height:150px;background:#036">Picture</div>
<script>
var e=document.getElementById('b');
addEventListener('load',function(){setTimeout(function(){e.style.transform='translateX(200px)';
setTimeout(function(){var t0=performance.now();(function f(){var p=Math.min(1,(performance.now()-t0)/800);e.style.transform='translateX('+(200*(1-p)*(1-p)).toFixed(2)+'px) rotate('+(-7*p).toFixed(3)+'deg)';if(p<1)requestAnimationFrame(f)})()},500)},200)});
</script>`;
const early = `<!doctype html><style>body{margin:0;font:30px sans-serif}.t{width:200px;height:50px;opacity:0;transition:opacity .4s}.go .t{opacity:1}</style>
<div id="row"><div class="t" style="transition-delay:.1s">One</div><div class="t" style="transition-delay:.3s">Two</div><div class="t" style="transition-delay:.5s">Three</div></div>
<script>setTimeout(function(){row.className='go'},300)</script><p>${'words '.repeat(400)}</p><script src="/late.js"></script>`;
const srv = http.createServer((q, r) => {
  if (q.url === '/late.js') return setTimeout(() => { r.writeHead(200, { 'content-type': 'text/javascript' }); r.end(''); }, 2500);
  r.writeHead(200, { 'content-type': 'text/html' }); r.end(q.url === '/early' ? early : live); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const browser = await launch();
const run = async (poseFirst) => {
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 } });
  await ctx.addInitScript(INTRO_INIT, { poseFirst });
  const page = await ctx.newPage();
  await page.goto(`http://127.0.0.1:${srv.address().port}/`, { waitUntil: 'load' });
  await page.waitForTimeout(3000);
  await markIntros(page);
  const r = await page.evaluate(() => JSON.parse(document.getElementById('b').getAttribute('data-pv-reveal') || 'null'));
  await ctx.close(); return r;
};
const ex = (t) => { const m = /matrix\(([^)]+)\)/.exec(t || ''); if (m) return +m[1].split(',')[4]; const x = /translateX\(([-\d.]+)px/.exec(t || ''); return x ? +x[1] : 0; };
try {
  const on = await run(true);
  assert.ok(on && on.a.length === 1, `the opening is kept as one (${JSON.stringify(on && on.a.map((x) => x.d))})`);
  const k = on.a[0].k;
  assert.ok(Math.abs(ex(k[0].transform) - 200) < 2, `it starts at the start pose, a width to the side (${k[0].transform})`);
  assert.ok(on.a[0].d >= 600 && on.a[0].d <= 1100, `and runs as long as the tween (${on.a[0].d})`);
  const off = await run(false);
  const k0 = off && off.a[0].k[0].transform;
  assert.ok(!off || !k0 || k0 === 'none' || Math.abs(ex(k0)) < 2 || off.a.length > 1, `without it the set is read as before (${JSON.stringify(off)})`.slice(0, 300));
  const tabs = async (early) => {
    const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 } });
    await ctx.addInitScript(INTRO_INIT, { early });
    const page = await ctx.newPage();
    await page.goto(`http://127.0.0.1:${srv.address().port}/early`, { waitUntil: 'load' });
    await markIntros(page);
    const r = await page.evaluate(() => [...document.querySelectorAll('.t')].map((e) => JSON.parse(e.getAttribute('data-pv-reveal') || 'null')));
    await ctx.close(); return r;
  };
  const [t, t0] = await Promise.all([tabs(true), tabs(false)]);
  assert.ok(t.every((x) => x && x.a.length === 1 && +x.a[0].k[0].opacity === 0 && x.a[0].d === 400), `each tab's fade is kept (${JSON.stringify(t)})`.slice(0, 400));
  assert.deepEqual(t.map((x) => x.a[0].dl), [100, 300, 500], 'one after the other');
  assert.ok(t.every((x) => x.st < 100), `starting as the copy opens (${t.map((x) => x.st)})`);
  assert.ok(t0.every((x) => !x), 'watched only from when the content is ready, they are missed');
  console.log('intro pose first: ok');
} finally { await browser.close(); srv.close(); }
