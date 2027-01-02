// A part the page's code hides once its section has been scrolled past (Zipline's pinned "drone journey": display
// none at the end of its run, lines and all) is still recorded by the scroll-effect recorder (capture.mjs
// scrollLinked): its size is the largest seen on the way down, not the size at the foot of the page, where it had
// none and was passed over; the copy showed several screens of empty background (custom-built sites, round 5,
// 2026-12-23). With the switch off it is passed over as before. PRESERVE_OFF=scrollSizeSeen
// Usage: node test-scroll-linked-hidden-after.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { scrollLinked } from './capture.mjs';

const html = `<!doctype html><html><style>body{margin:0}section{height:1400px}#story{height:900px;background:#eee}.line{height:80px}</style>
<section></section>
<section><div id="story"><div class="line" id="l1" style="opacity:0">Delivery that</div></div></section>
<section></section><section></section><section></section>
<script>function f(){var s=document.getElementById('story'),l=document.getElementById('l1'),y=scrollY;l.style.opacity=y>900?'1':'0';s.style.display=y>3600?'none':'block'}
addEventListener('scroll',f);f()</script></html>`;

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const run = async () => { await page.setContent(html); await scrollLinked(page); return page.evaluate(() => document.getElementById('l1').getAttribute('data-pv-scroll')); };
const got = await run();
process.env.PRESERVE_OFF = 'scrollSizeSeen';
const off = await run();
delete process.env.PRESERVE_OFF;
// Panels that hold still while the next slides over them: the site stops moving a covered panel's picture, and it is
// left wherever the way there put it (Kerimé Ataker's three photos, 2027-01-01). All are recorded.
const stack = `<!doctype html><html><style>body{margin:0}.p{position:sticky;top:0;height:800px;overflow:hidden;background:#fff}.p img{display:block;width:100%;height:800px;background:#48c}.g{height:900px}</style>
<div class="g"></div><div><div class="p"><img id="a"></div><div class="p"><img id="b"></div><div class="p"><img id="c"></div></div><div class="g"></div><div class="g"></div>
<script>var P=[].slice.call(document.querySelectorAll('.p')),last=0;function f(){var y=scrollY,up=y<last;last=y;P.forEach(function(p,i){var at=900+i*800,d=(y-at)/8;if(Math.abs(d)>100)d=up?-46:(d<0?100:-100);p.firstChild.style.transform='translateY('+Math.round(-d)+'px) scale(1.2)'})}addEventListener('scroll',f);f()</script></html>`;
process.env.PRESERVE_PLATFORM = 'any';
const panels = async (off) => { if (off) process.env.PRESERVE_OFF = off; await page.setContent(stack); await scrollLinked(page); delete process.env.PRESERVE_OFF; return page.evaluate(() => ['a', 'b', 'c'].filter((i) => document.getElementById(i).hasAttribute('data-pv-scroll')).join('')); };
const all = await panels(), few = await panels('scrollCovered'); delete process.env.PRESERVE_PLATFORM;
await browser.close();
assert.ok(got, 'the line inside a section hidden at the foot of the page is recorded');
const pts = JSON.parse(got);
assert.ok(pts.some((p) => p[2] < 0.05) && pts.some((p) => p[2] > 0.95), `it goes from hidden to shown (${got})`);
assert.equal(off, null, 'switch off: passed over, as before');
assert.equal(all, 'abc', 'all three pictures are recorded'); assert.ok(few.length < 3, 'switch off: the covered ones are not, as before: ' + few);
console.log('scroll-linked-hidden-after: ok');
