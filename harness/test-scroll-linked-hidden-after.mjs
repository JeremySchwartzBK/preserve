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
await browser.close();
assert.ok(got, 'the line inside a section hidden at the foot of the page is recorded');
const pts = JSON.parse(got);
assert.ok(pts.some((p) => p[2] < 0.05) && pts.some((p) => p[2] > 0.95), `it goes from hidden to shown (${got})`);
assert.equal(off, null, 'switch off: passed over, as before');
console.log('scroll-linked-hidden-after: ok');
