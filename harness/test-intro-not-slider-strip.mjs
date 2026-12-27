// The strip a slideshow library slides its pictures along is not an opening animation. A row that plays by itself
// took its first step while the page opened; the step read as the strip's opening and was kept for the reveal script,
// and the copy, which runs such slideshows with a script of ours, was given a second hand on the same strip (five of
// the six on Tote Label's page; its picture row that plays by itself stood still; Shopify round 4, 2026-12-22).
// (The strip here sits a hair off the page's plane, as a slideshow's does: its place reads back from the browser the
// way the record wrote it.) A heading that fades in as the page opens is still kept. Usage: node test-intro-not-slider-strip.mjs
import http from 'node:http';
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch } = await import('./lib.mjs');
const { INTRO_INIT, markIntros } = await import('./capture.mjs');

const live = `<!doctype html><style>body{margin:0;font:30px sans-serif}h1{animation:in 1s .2s both}@keyframes in{from{opacity:0;transform:translateY(30px)}}
.swiper{overflow:hidden;width:633px;height:200px}.swiper-wrapper{display:flex;gap:1px;transform:translate3d(0px,0px,1px);transition:transform .5s ease}.swiper-slide{flex:none;width:210px;height:200px;background:#c63}</style>
<h1 id="h">Hello</h1><div class="swiper"><div class="swiper-wrapper" id="strip">${'<div class="swiper-slide"></div>'.repeat(8)}</div></div>
<div data-pv-gal="{}" id="deck"><div data-pv-gi="0" id="s0"><p><b class="w" id="w0">Kids</b> <b class="w" id="w1">Of</b> <b id="w2" style="display:inline-block">Immigrants</b></p><i class="w" id="late">much later</i></div><div data-pv-gi="1" id="s1" class="w">a slide</div></div>
<style>.w{display:inline-block;animation:in .6s .2s both}#w1{animation-delay:.3s}#late{animation-delay:3.4s}</style>
<script>var w2=document.getElementById('w2');w2.animate({opacity:[0]},{duration:0,fill:'both'});w2.animate({opacity:[1]},{duration:600,delay:300,fill:'both'});
var t=document.getElementById('strip'),i=0;function step(){i=(i+1)%5;t.style.transform='translate3d('+(-211*i)+'px,0px,1px)'}setTimeout(function(){step();setInterval(step,6000)},700);</script>`;
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(live); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const browser = await launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 } });
  await ctx.addInitScript(INTRO_INIT, { endOnly: true });
  const page = await ctx.newPage();
  await page.goto(`http://127.0.0.1:${srv.address().port}/`, { waitUntil: 'load' });
  await markIntros(page);
  const got = await page.evaluate(() => [...document.querySelectorAll('[data-pv-reveal]')].map((e) => e.id));
  assert.ok(got.includes('h'), `the heading's opening is kept (${got})`);
  assert.ok(!got.includes('strip'), `the slideshow's strip is not (${got})`);
  // Words on the slide the page opens with rise into place (SoccerMaxx, 2026-12-27); a slide itself, or words that
  // come after the slideshow may have moved on, stay the slideshow's.
  assert.ok(got.includes('w0') && got.includes('w1'), `the opening slide's words keep their opening (${got})`);
  const w2 = await page.evaluate(() => { const e = document.getElementById('w2'), v = e.getAttribute('data-pv-reveal'); return v && JSON.parse(v).a.map((x) => x.k.map((f) => f.opacity).join('>')).join(); });
  assert.equal(w2, '0>1', 'and one whose animation names only its end starts from how it stood: ' + w2);
  assert.ok(!got.includes('s1') && !got.includes('s0') && !got.includes('late'), `slides and late words do not (${got})`);
  process.env.PRESERVE_OFF = 'introSlideWords';
  const p2 = await ctx.newPage(); await p2.goto(`http://127.0.0.1:${srv.address().port}/`, { waitUntil: 'load' }); await markIntros(p2);
  assert.ok(!(await p2.evaluate(() => document.getElementById('w0').hasAttribute('data-pv-reveal'))), 'the rule off: left out, as before');
  console.log('intro not slider strip: ok');
} finally { await browser.close(); srv.close(); }
