// A figure that grows and shrinks on a timer, holding still between (a "breathing" figure: scale 0.8 to 1 and back,
// with a hold at each end that outlasts the scroll-effect recorder's wait at a place). It was seen settled at every
// place, passed coming back up as "between its two ends", and was kept as tied to the scroll: the copy moved it only
// as the page scrolled (soulsparitual.com, Webflow clean test, 2026-12-26). Readings that swing back and forth down the
// page set it aside as a timer (capture.mjs scrollLinked, PRESERVE_OFF=scrollBackForth). A box that rises with the
// scroll is still kept.
// Usage: node test-scroll-linked-back-forth.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'any';
const { launch } = await import('./lib.mjs');
const { scrollLinked } = await import('./capture.mjs');

const html = `<!doctype html><html><style>body{margin:0}section{height:1400px}#b{display:block;height:300px;width:300px;background:#c63;transition:transform 400ms ease}#r{display:block;height:200px;width:200px;background:#36c}</style>
<section></section><section><i id="b"></i><i id="r"></i></section><section></section><section></section>
<script>var b=document.getElementById('b'),r=document.getElementById('r'),big=false;
var vis=false;new IntersectionObserver(function(es){vis=es[0].isIntersecting}).observe(b);
setInterval(function(){if(!vis)return;big=!big;b.style.transform='scale('+(big?1:0.8)+')'},3000);
function f(){r.style.transform='translateY('+Math.max(0,Math.min(128,(2200-scrollY)/4)).toFixed(2)+'px)'}addEventListener('scroll',f);f()</script></html>`;

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
const run = async () => { await page.setContent(html); await scrollLinked(page); return page.evaluate(() => ({ b: document.getElementById('b').getAttribute('data-pv-scroll'), r: document.getElementById('r').getAttribute('data-pv-scroll') })); };
const on = await run();
const off = process.env.DBG ? (process.env.PRESERVE_OFF = 'scrollBackForth', await run()) : { b: null, r: null };
delete process.env.PRESERVE_OFF;
await browser.close();
if (process.env.DBG) console.log(JSON.stringify({ on: { b: !!on.b, r: !!on.r }, off: { b: !!off.b, r: !!off.r } }));
assert.ok(on.r, 'the box that rises with the scroll is recorded');
assert.equal(on.b, null, 'the breathing figure is not tied to the scroll');
// (Switched off, whether the figure is caught as a timer depends on where its round falls at each place: kept as tied
// to the scroll on a quiet machine, set aside on a busy one. Not asserted.)
console.log('scroll-linked back and forth: ok');
process.exit(0);
