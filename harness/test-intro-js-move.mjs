// An opening a motion library plays half itself: the fade is an animation the browser runs, the rise is written on
// the part frame by frame by the library's script. Hadrian's two hero buttons rose 10 px as they faded in; the copy
// kept only the fade, and once the page was drawn again they stood 10 px low (custom-built sites, round 7,
// 2026-12-24). The rise is kept as an animation of its own and the part saved at its end. With PRESERVE_OFF=introJsMove
// it is not. Usage: node test-intro-js-move.mjs
import http from 'node:http';
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'any';
const { launch } = await import('./lib.mjs');
const { INTRO_INIT, markIntros, openingsAtEnd } = await import('./capture.mjs');

const live = `<!doctype html><meta name="viewport" content="width=device-width"><style>body{margin:0;font:30px sans-serif}</style>
<div id="b" style="opacity:0;transform:translateY(10px);width:200px;height:50px;background:#036">Button</div>
<script>
var e=document.getElementById('b');
e.animate([{opacity:0},{opacity:1}],{duration:500,delay:300,easing:'ease',fill:'forwards'});
setTimeout(function(){var t0=performance.now();(function f(){var p=Math.min(1,(performance.now()-t0)/500);e.style.transform='translateY('+(10*(1-p)).toFixed(2)+'px)';if(p<1)requestAnimationFrame(f);else e.style.transform='none'})()},300);
</script>`;
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(live); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const browser = await launch();
const run = async () => {
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 } });
  await ctx.addInitScript(INTRO_INIT);
  const page = await ctx.newPage();
  await page.goto(`http://127.0.0.1:${srv.address().port}/`, { waitUntil: 'load' });
  await page.waitForTimeout(2500);
  await markIntros(page);
  // The page is drawn again: the part comes back in its start look.
  await page.evaluate(() => { const e = document.getElementById('b'); e.getAnimations().forEach((a) => a.cancel()); e.style.opacity = '0'; e.style.transform = 'translateY(10px)'; });
  await page.evaluate(openingsAtEnd, /introJsMove/.test(process.env.PRESERVE_OFF || ''));
  const r = await page.evaluate(() => { const e = document.getElementById('b'); return { rv: JSON.parse(e.getAttribute('data-pv-reveal') || 'null'), tr: getComputedStyle(e).transform, op: getComputedStyle(e).opacity }; });
  await ctx.close(); return r;
};
try {
  const on = await run();
  assert.ok(on.rv, 'the opening is kept');
  const mv = on.rv.a.find((x) => x.k.some((f) => f.transform != null));
  assert.ok(mv, `the rise is kept with the fade (${JSON.stringify(on.rv.a.map((x) => Object.keys(x.k[0])))})`);
  assert.ok(/10px/.test(mv.k[0].transform) || /matrix\(1, 0, 0, 1, 0, 10\)/.test(mv.k[0].transform), `it starts 10 px low (${mv.k[0].transform})`);
  assert.ok(mv.dl >= 150 && mv.dl <= 500 && mv.d >= 300 && mv.d <= 800, `with the fade's timing (dl ${mv.dl}, d ${mv.d})`);
  assert.equal(on.op, '1'); assert.ok(on.tr === 'none' || /matrix\(1, 0, 0, 1, 0, 0\)/.test(on.tr), `saved at its end (${on.tr})`);
  process.env.PRESERVE_OFF = 'introJsMove';
  const off = await run();
  assert.ok(off.rv && !off.rv.a.some((x) => x.k.some((f) => f.transform != null)), 'with the switch off only the fade is kept');
  assert.ok(/0, 10\)/.test(off.tr), `and the part stays low (${off.tr})`);
  console.log('intro js move: ok');
} finally { await browser.close(); srv.close(); }
