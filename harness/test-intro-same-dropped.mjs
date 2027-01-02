// An opening that draws the same at every frame: fondationrilke.ch's header had one from "none" to the matrix that
// moves nothing, in one frame. A visitor sees nothing of it, but the copy wrote its end over the header when it
// finished, and that outranked the header's own player, so the header that hides as the page is scrolled down stayed
// at the top (Webflow thread, 2026-12-25). Such an opening is not kept; a real one beside it still is. With
// PRESERVE_OFF=introSameDropped it is kept again.
// Also: a hold of no length (opacity 0 to 0 in 0 ms) ahead of a real fade, as Hadrian's headline words have on some
// loads, does not cost the fade its place (custom-built sites, round 12, 2026-12-27; PRESERVE_OFF=introInstantDropped).
// Also: a rise the site plays again just as the notes are read (Burnside replays a section's entrance as the page comes
// back up) is still the opening it was (Shopify held-back stores, 2026-12-30; PRESERVE_OFF=introMidMove).
// Also: a rise whose end is written in three dimensions ("translate3d(0px, 0px, 0px)") ends on the look the part stands at
// (Puntaloca's words under its first photo, 2027-01-01; PRESERVE_OFF=introFlat3d).
// Usage: node test-intro-same-dropped.mjs
import http from 'node:http';
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'any';
const { launch } = await import('./lib.mjs');
const { INTRO_INIT, markIntros } = await import('./capture.mjs');

const live = `<!doctype html><meta name="viewport" content="width=device-width"><style>body{margin:0;font:30px sans-serif}</style>
<div id="h" style="width:600px;height:60px;background:#222">Header</div>
<div id="b" style="width:200px;height:50px;background:#036">Button</div>
<div id="w" style="width:200px;height:50px;background:#630">Word</div>
<div id="m" class="go" style="width:200px;height:50px;background:#360">Heading</div><style>@keyframes up{from{transform:translateY(60px)}to{transform:translateY(0)}}#m.go{animation:up .6s ease}#m.re{animation:up 20s linear}</style>
<div id="d" style="width:200px;height:50px;background:#306;transform:translateY(0px)">Rise</div>
<script>
document.getElementById('d').animate([{transform:'translate3d(0px, 24px, 0px)'},{transform:'translate3d(0px, 0px, 0px)'}],{duration:600,delay:100,fill:'both'});
document.getElementById('h').animate([{transform:'none'},{transform:'matrix(1, 0, 0, 1, 0, 0)'}],{duration:16,delay:200,fill:'forwards'});
document.getElementById('b').animate([{opacity:0},{opacity:1}],{duration:500,delay:200,easing:'ease',fill:'forwards'});
const w = document.getElementById('w'); w.animate([{opacity:0},{opacity:0}],{duration:0,fill:'forwards'}); w.animate([{opacity:0},{opacity:1}],{duration:500,delay:50,fill:'forwards'});
</script>`;
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(live); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const browser = await launch();
const run = async () => {
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 } });
  await ctx.addInitScript(INTRO_INIT);
  const page = await ctx.newPage();
  await page.goto(`http://127.0.0.1:${srv.address().port}/`, { waitUntil: 'load' });
  await page.waitForTimeout(4600);
  await page.evaluate(() => { document.getElementById('m').className = 're'; }); await page.waitForTimeout(400);
  await markIntros(page);
  const r = await page.evaluate(() => ({ h: document.getElementById('h').getAttribute('data-pv-reveal'), b: document.getElementById('b').getAttribute('data-pv-reveal'), w: document.getElementById('w').getAttribute('data-pv-reveal'), m: document.getElementById('m').getAttribute('data-pv-reveal'), d: document.getElementById('d').getAttribute('data-pv-reveal'), at: document.getElementById('m').getAnimations()[0].currentTime }));
  await ctx.close(); return r;
};
try {
  const on = await run();
  assert.ok(on.b, 'the real fade is kept: ' + JSON.stringify(on));
  assert.equal(on.h, null, 'the opening that draws the same throughout is not kept: ' + on.h);
  assert.ok(on.w, 'the fade after a hold of no length is kept: ' + JSON.stringify(on));
  assert.equal(JSON.parse(on.w).a.length, 1, 'only the fade is played: ' + on.w);
  assert.ok(on.m && JSON.parse(on.m).a[0].d === 600, 'the rise being replayed is kept as it opened: ' + on.m);
  assert.ok(on.at > 300 && on.at < 12000, 'and the replay goes on where it was: ' + on.at);
  assert.ok(on.d && JSON.parse(on.d).a[0].d === 600, 'the rise written in three dimensions is kept: ' + on.d);
  process.env.PRESERVE_OFF = 'introFlat3d';
  assert.equal((await run()).d, null, 'with introFlat3d off it is lost');
  process.env.PRESERVE_OFF = 'introMidMove';
  assert.equal((await run()).m, null, 'with introMidMove off it is lost');
  process.env.PRESERVE_OFF = 'introSameDropped';
  const off = await run();
  assert.ok(off.h, 'with the switch off it is kept again (the test sees what it means to): ' + JSON.stringify(off));
  process.env.PRESERVE_OFF = 'introInstantDropped';
  const off2 = await run();
  assert.equal(off2.w, null, 'with introInstantDropped off the fade is left out again (the test sees what it means to): ' + JSON.stringify(off2));
  console.log('intro same dropped: ok');
} finally { await browser.close(); srv.close(); }
