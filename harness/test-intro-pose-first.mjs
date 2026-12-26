// An opening a site's script plays in two moves: it puts the part at its start pose in one frame, and a moment later
// tweens it in frame by frame from there. Ravetree's phone hero (Webflow interactions): its two pictures were put a
// width to the side at once, then turned and slid in over a second and a half; the one-frame set was taken for an
// opening of its own, the tween after it for a slideshow's next step, and the copy had the pictures simply there
// (custom-built sites, 2026-12-26). The set is the opening's start. With the watcher's poseFirst off it is not.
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
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(live); }).listen(0);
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
  console.log('intro pose first: ok');
} finally { await browser.close(); srv.close(); }
