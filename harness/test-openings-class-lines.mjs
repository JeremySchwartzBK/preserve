// A holder whose class list is written over several lines (class="\n  #media \n  @animate-loading\n", as some store
// themes write theirs) begins with white space. The step that gives an opening's holders back the class names the
// opening left them read such a list's first name as nothing and wrote an empty class list on it: DLG International's
// dark banner was saved as its pale loading shimmer, and Augustink's logo link lost its place in the phone header
// (Shopify round 5, 2026-12-26). The holder keeps its class list, and one set back to a start variant is still
// brought to the variant the opening left it in.
// Usage: node test-openings-class-lines.mjs
import http from 'node:http';
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'any';
const { launch } = await import('./lib.mjs');
const { INTRO_INIT, markIntros, openingsAtEnd } = await import('./capture.mjs');

const live = `<!doctype html><style>body{margin:0}.wrap{position:relative;height:300px;background:#222}.wrap.dark{background:#111}
.tile{position:absolute;left:0;top:0;width:200px;height:300px;background:#fbf3e2}.v-start .tile{height:300px}.v-end .tile{height:120px}</style>
<div class="
    wrap
    dark
" id="w"><div class="tile" id="t"></div></div>
<div class="
    wrap
    v-start
" id="w2"><div class="tile" id="t2"></div></div>
<script>setTimeout(function(){for(const id of ['t','t2'])document.getElementById(id).animate([{transform:'translateY(60px)',opacity:0},{transform:'none',opacity:1}],{duration:400,easing:'ease'});
document.getElementById('w2').setAttribute('class','\\n    wrap\\n    v-end\\n')},200);</script>`;
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(live); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const browser = await launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 } });
  await ctx.addInitScript(INTRO_INIT);
  const page = await ctx.newPage();
  await page.goto(`http://127.0.0.1:${srv.address().port}/`, { waitUntil: 'load' });
  await page.waitForTimeout(1500);
  await markIntros(page);
  assert.ok(await page.evaluate(() => document.querySelectorAll('[data-pv-reveal]').length >= 2), 'both openings are recorded (the test sees what it means to)');
  // A later step sets the second holder back to its start variant.
  await page.evaluate(() => document.getElementById('w2').setAttribute('class', '\n    wrap\n    v-start\n'));
  await page.evaluate(openingsAtEnd, [false, true]);
  const r = await page.evaluate(() => ({ a: document.getElementById('w').className.trim().split(/\s+/).join(' '), b: document.getElementById('w2').className.trim().split(/\s+/).join(' '), bg: getComputedStyle(document.getElementById('w')).backgroundColor }));
  assert.equal(r.a, 'wrap dark', 'a holder with its class list over several lines keeps it: ' + JSON.stringify(r));
  assert.equal(r.bg, 'rgb(17, 17, 17)', 'and so its look');
  assert.equal(r.b, 'wrap v-end', 'and one set back to its start is on the variant the opening left it in: ' + JSON.stringify(r));
  await ctx.close();
  console.log('openings, class lists over several lines: ok');
} finally { await browser.close(); srv.close(); }
