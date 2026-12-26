// Two holders of one kind, one inside the other (both class lists begin "relative"), above a part with an opening.
// The step that gives an opening's holders back the class names the opening left them took, for each holder, the
// first list noted with that first name: the inner one's. Wealthfront's hero box ("relative overflow-hidden" with its
// dark gradient) was given the inner box's list and saved pale under white words (held-back custom sites, 2026-12-26).
// A holder keeps a list the opening left as it is, and else takes the one noted at its own depth
// (capture.mjs openingsAtEnd, PRESERVE_OFF=openingsSameDepth / window.__pvNoOpenSameDepth).
// Usage: node test-openings-same-depth.mjs
import http from 'node:http';
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'any';
const { launch } = await import('./lib.mjs');
const { INTRO_INIT, markIntros, openingsAtEnd } = await import('./capture.mjs');

const live = `<!doctype html><style>body{margin:0}.relative{position:relative}.dark{background:#230b59}.box{padding:20px}
.v-start .t{height:300px}.v-end .t{height:120px}</style>
<div class="relative dark" id="o"><div class="relative box v-start" id="i"><div class="t" id="t" style="width:200px;background:#fff">Hi</div></div></div>
<script>setTimeout(function(){document.getElementById('t').animate([{transform:'translateY(60px)',opacity:0},{transform:'none',opacity:1}],{duration:400,easing:'ease'});
document.getElementById('i').setAttribute('class','relative box v-end')},200);</script>`;
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(live); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const browser = await launch();
const run = async (off) => {
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 } });
  await ctx.addInitScript(INTRO_INIT);
  const page = await ctx.newPage();
  await page.goto(`http://127.0.0.1:${srv.address().port}/`, { waitUntil: 'load' });
  await page.waitForTimeout(1500);
  await markIntros(page);
  assert.ok(await page.evaluate(() => !!document.querySelector('#t[data-pv-reveal]')), 'the opening is recorded (the test sees what it means to)');
  await page.evaluate(() => document.getElementById('i').setAttribute('class', 'relative box v-start'));
  await page.evaluate((o) => { window.__pvNoOpenSameDepth = o; }, off);
  await page.evaluate(openingsAtEnd, [false, true]);
  const r = await page.evaluate(() => ({ o: document.getElementById('o').className, i: document.getElementById('i').className }));
  await ctx.close(); return r;
};
try {
  const on = await run(false), off = await run(true);
  if (process.env.DBG) console.log(JSON.stringify({ on, off }));
  assert.equal(on.o, 'relative dark', 'the outer holder keeps its own list: ' + JSON.stringify(on));
  assert.equal(on.i, 'relative box v-end', 'the inner one is on the variant the opening left it in: ' + JSON.stringify(on));
  assert.notEqual(off.o, 'relative dark', 'switched off, the outer one takes the inner list: ' + JSON.stringify(off));
  console.log('openings, holders of one kind at two depths: ok');
} finally { await browser.close(); srv.close(); }
process.exit(0);
