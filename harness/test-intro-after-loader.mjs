// A page that opens behind a loading screen (capitalgroupdc.com: a logo and counter for about three seconds, then the
// hero heading rises in): the copy has no loading screen, so its first-screen openings waited out that time on an empty
// hero. Where every opening on the first screen starts after a second, they are brought forward together to start as
// the copy opens, keeping their own stagger. Openings that start early are left as they were. PRESERVE_OFF=introAfterLoader
// Usage: node test-intro-after-loader.mjs
import http from 'node:http';
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'any';
const { launch } = await import('./lib.mjs');
const { INTRO_INIT, markIntros } = await import('./capture.mjs');
const page0 = (t) => `<!doctype html><style>body{margin:0;font:30px sans-serif}.in{animation:in .8s both}@keyframes in{from{opacity:0;transform:translateY(40px)}}
#load{position:fixed;inset:0;background:#123;z-index:9}</style><div id="load"></div><h1 id="a">Capital</h1><p id="b">Group</p>
<script>setTimeout(function(){document.getElementById('load').remove();document.getElementById('a').classList.add('in');setTimeout(function(){document.getElementById('b').classList.add('in')},300)},${t})</script>`;
let html = '';
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(html); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const base = `http://127.0.0.1:${srv.address().port}`;
const browser = await launch();
const run = async (t, off) => {
  if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
  html = page0(t);
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 } }); await ctx.addInitScript(INTRO_INIT);
  const p = await ctx.newPage(); await p.goto(base + '/', { waitUntil: 'load' }); await p.waitForTimeout(t + 1800);
  await markIntros(p);
  const got = Object.fromEntries(await p.evaluate(() => [...document.querySelectorAll('[data-pv-reveal]')].map((e) => { const c = JSON.parse(e.getAttribute('data-pv-reveal')); return [e.id, (c.st || 0) + (c.a[0].dl || 0)]; })));
  await ctx.close(); return got;
};
try {
  const late = await run(2000);
  assert.ok(late.a != null && late.b != null, 'both openings are kept: ' + JSON.stringify(late));
  assert.ok(late.a < 600, 'the heading now starts as the copy opens: ' + JSON.stringify(late));
  assert.ok(Math.abs(late.b - late.a - 300) < 150, 'and the line keeps its stagger after it: ' + JSON.stringify(late));
  const off = await run(2000, 'introAfterLoader');
  assert.ok(off.a > 1700, 'with the switch off it waits out the loading screen: ' + JSON.stringify(off));
  const early = await run(300);
  assert.ok(early.a > 150 && early.a < 700, 'an opening that starts early is left as it was: ' + JSON.stringify(early));
  console.log('intro after loader: ok');
} finally { await browser.close(); srv.close(); }
