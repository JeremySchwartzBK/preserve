// A mark the site's own code keeps on a part only while it is in the window (capture.mjs markInViewStates): Horizon,
// Shopify's own theme family, lets a product row be swiped only while its carousel carries "in-viewport", and the copy,
// saved from the top of the page, kept every row further down locked (Light It Up, Shopify round 3, 2026-12-11).
// The marks are noted, also for its like off to the side of the window, and the build writes them in. A mark that stays once given (a part that has arrived), and one
// that follows how far the page is scrolled (a header's), are left alone.
// Usage: node test-in-view-states.mjs   (needs Playwright's Chromium)
import assert from 'node:assert/strict';
import * as cheerio from 'cheerio';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch } = await import('./lib.mjs');
const { markInViewStates } = await import('./capture.mjs');
const html = `<!doctype html><html><head><style>body{margin:0}header{position:fixed;top:0;height:40px;width:100%}.gap{height:2600px}
x-row{display:block;height:200px}x-row:not([in-viewport]) .slides{overflow:hidden}.slides{overflow-x:scroll;display:flex}.slides div{flex:0 0 300px;height:200px}
.band{height:200px}.once{height:200px}</style></head><body><header id="h">h</header><div class="gap"></div>
<div style="display:flex;width:390px;overflow:hidden"><x-row id="card1" class="card" style="flex:0 0 300px">c</x-row><x-row id="card2" class="card" style="flex:0 0 300px">c</x-row><x-row id="card3" class="card" style="flex:0 0 300px">c</x-row></div>
<x-row id="row"><div class="slides"><div>1</div><div>2</div><div>3</div></div></x-row><div class="band" id="band">b</div><div class="band paused" id="strip">words gliding</div><div class="band paused" id="strip2">logos gliding<img data-pv-reveal="{}" alt=""></div><div class="band" id="band2">b<img data-pv-reveal="{}" alt=""></div><div class="once" id="once">o</div><video id="film" autoplay muted style="display:block;width:200px;height:100px"></video><div class="gap"></div>
<script>
new IntersectionObserver(function(es){es.forEach(function(e){e.target.toggleAttribute('in-viewport',e.isIntersecting)})}).observe(document.getElementById('row'));
var io=new IntersectionObserver(function(es){es.forEach(function(e){e.target.toggleAttribute('in-viewport',e.isIntersecting)})});document.querySelectorAll('.card').forEach(function(c){io.observe(c)});
new IntersectionObserver(function(es){es.forEach(function(e){e.target.classList.toggle('is-inview',e.isIntersecting)})}).observe(document.getElementById('band'));
new IntersectionObserver(function(es){es.forEach(function(e){e.target.classList.toggle('paused',!e.isIntersecting)})}).observe(document.getElementById('strip'));
new IntersectionObserver(function(es){es.forEach(function(e){e.target.classList.toggle('paused',!e.isIntersecting)})}).observe(document.getElementById('strip2'));
new IntersectionObserver(function(es){es.forEach(function(e){e.target.classList.toggle('is-inview',e.isIntersecting)})}).observe(document.getElementById('band2'));
new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting)e.target.classList.add('arrived')})}).observe(document.getElementById('once'));
new IntersectionObserver(function(es){es.forEach(function(e){e.target.toggleAttribute('autoplay',!e.isIntersecting)})}).observe(document.getElementById('film'));
addEventListener('scroll',function(){document.getElementById('h').classList.toggle('scrolled',scrollY>100)});
</script></body></html>`;
const b = await launch();
try {
  const p = await b.newPage({ viewport: { width: 390, height: 700 } });
  await p.setContent(html);
  const n = await markInViewStates(p);
  assert.equal(n, 7, `seven parts marked: ${JSON.stringify(n)}`);
  // A strip that holds entrances we replay (its pictures fade in as they load) still loses "paused" (Glacier's maker
  // logos, 2026-12-25); a mark put ON in the window on such a part is left alone as before.
  assert.deepEqual(JSON.parse(await p.evaluate(() => document.getElementById('strip2').getAttribute('data-pv-iv'))), { a: {}, c: [], x: ['paused'], ax: [] }, 'a strip holding entrances is noted too');
  assert.equal(await p.evaluate(() => document.getElementById('band2').getAttribute('data-pv-iv')), null, 'an in-window mark on a part holding entrances is left alone');
  { process.env.PRESERVE_OFF = 'inViewOffHolds'; const q = await b.newPage({ viewport: { width: 390, height: 700 } }); await q.setContent(html); await markInViewStates(q);
    assert.equal(await q.evaluate(() => document.getElementById('strip2').getAttribute('data-pv-iv')), null, 'switch off: left alone, as before'); await q.close(); delete process.env.PRESERVE_OFF; }
  // A mark worn only while out of the window ("paused" on a strip of gliding words: Hikeep, SoccerMaxx, 2026-12-23).
  assert.deepEqual(JSON.parse(await p.evaluate(() => document.getElementById('strip').getAttribute('data-pv-iv'))), { a: {}, c: [], x: ['paused'], ax: [] }, 'noted to be taken off');
  assert.deepEqual(await p.evaluate(() => ['card1', 'card2', 'card3'].map((id) => document.getElementById(id).getAttribute('data-pv-iv'))), Array(3).fill('{"a":{"in-viewport":""},"c":[]}'), 'a card off to the side of the window is kept like the ones in it');
  const got = await p.evaluate(() => ['row', 'band', 'once', 'h'].map((id) => document.getElementById(id).getAttribute('data-pv-iv')));
  assert.deepEqual(JSON.parse(got[0]), { a: { 'in-viewport': '' }, c: [] });
  assert.deepEqual(JSON.parse(got[1]), { a: {}, c: ['is-inview'] });
  assert.equal(got[2], null, 'a mark that stays once given is left alone'); assert.equal(got[3], null, "the header's scroll mark is left alone");
  // A film's own play marks are left to the film code (Amby's phone hero film, Framer, 2026-12-25).
  assert.equal(await p.evaluate(() => document.getElementById('film').getAttribute('data-pv-iv')), null, "a film's autoplay is left alone");
  assert.equal(await p.evaluate(() => scrollY), 0, 'back at the top');
  // What the build does with the note (build.mjs): the marks written in, the note gone.
  const src = await import('node:fs').then((fs) => fs.readFileSync(new URL('./build.mjs', import.meta.url), 'utf8'));
  assert.ok(/\$\('\[data-pv-iv\]'\)\.each/.test(src), 'the build writes the marks in');
  const $ = cheerio.load(await p.content());
  $('[data-pv-iv]').each((_, el) => { const d = JSON.parse($(el).attr('data-pv-iv')); for (const k in d.a || {}) $(el).attr(k, d.a[k]); for (const c of d.c || []) $(el).addClass(c); for (const c of d.x || []) $(el).removeClass(c); for (const k of d.ax || []) $(el).removeAttr(k); $(el).removeAttr('data-pv-iv'); });
  assert.ok($('#row').attr('in-viewport') !== undefined && $('#band').hasClass('is-inview') && !$('[data-pv-iv]').length);
  assert.ok(!$('#strip').hasClass('paused') && /d\.x \|\| \[\]\) \$\(el\)\.removeClass/.test(src), 'and the out-of-window mark taken off');
  console.log('in view states: ok');
} finally { await b.close(); }
process.exit(0);
