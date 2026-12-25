// A component that plays its opening by moving from a start variant to its own: Framer sets "Desktop - Start" on the
// holder, then its own variant, and the parts slide from the start's sizes to the new ones. Later steps of the capture
// set Petra Labs' hero back to its start, and the copy played the opening into the start's sizes: four cream tiles,
// slid away on the live page, stayed over the hero picture (held-back custom sites, 2026-12-25). The holders' class
// names as the opening left them are written back. With PRESERVE_OFF=openingsLayoutKept they are not.
// Usage: node test-openings-layout-kept.mjs
import http from 'node:http';
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'any';
const { launch } = await import('./lib.mjs');
const { INTRO_INIT, markIntros, openingsAtEnd } = await import('./capture.mjs');

const live = `<!doctype html><style>body{margin:0}.wrap{position:relative;height:600px}.tile{position:absolute;left:0;top:0;width:200px;height:600px;background:#fbf3e2}
.v-start .tile{height:600px}.v-end .tile{height:120px}</style>
<div class="wrap v-start" id="w"><div class="tile" id="t"></div></div>
<script>setTimeout(function(){var w=document.getElementById('w'),t=document.getElementById('t');w.className='wrap v-end';
t.animate([{transform:'translateY(240px) scaleY(5)'},{transform:'none'}],{duration:400,easing:'ease'})},200);</script>`;
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(live); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const browser = await launch();
const run = async () => {
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 } });
  await ctx.addInitScript(INTRO_INIT);
  const page = await ctx.newPage();
  await page.goto(`http://127.0.0.1:${srv.address().port}/`, { waitUntil: 'load' });
  await page.waitForTimeout(1500);
  await markIntros(page);
  // A later step sets it back, drawing the holder anew (the part inside comes along).
  await page.evaluate(() => { const w = document.getElementById('w'), n = document.createElement('div'); n.className = 'wrap v-start'; n.appendChild(document.getElementById('t')); w.replaceWith(n); n.id = 'w'; });
  await page.evaluate(openingsAtEnd, [false, true]);
  const r = await page.evaluate(() => ({ rv: !!document.getElementById('t').getAttribute('data-pv-reveal'), cls: document.getElementById('w').className, h: document.getElementById('t').getBoundingClientRect().height }));
  await ctx.close(); return r;
};
try {
  const on = await run();
  assert.ok(on.rv, 'the opening is kept: ' + JSON.stringify(on));
  assert.equal(on.cls, 'wrap v-end', 'the holder is back on the variant the opening left it in: ' + JSON.stringify(on));
  assert.equal(Math.round(on.h), 120, 'so the tile has its end size');
  process.env.PRESERVE_OFF = 'openingsLayoutKept';
  const off = await run();
  assert.equal(off.cls, 'wrap v-start', 'with the switch off it stays on its start (the test sees what it means to)');
  console.log('openings layout kept: ok');
} finally { await browser.close(); srv.close(); }
