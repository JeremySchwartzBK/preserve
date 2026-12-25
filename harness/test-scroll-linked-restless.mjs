// A part that turns by itself, slowly and without end, beside parts tied to the scroll. ReqSuite (a Webflow site, clean
// test of 2026-12-23): a badge turns a degree or two every quarter second, and three hero screens tilt as the page
// scrolls. At every place down the page the recorder waited the full five seconds for the badge to rest, ran out of
// its four minutes two thirds of the way down, kept nothing, and then read places it had never sampled: the step ended
// in an error on both layouts and the screens stood flat in the copy. The badge's turn was also too slow for the look
// after to call it a timer. Now a part still changing at the end of the wait is set aside as moving by itself and
// not waited for again, and a walk cut short no longer ends in an error.
// Here: a page tall enough that the old wait could not finish in time. Usage: node test-scroll-linked-restless.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { scrollLinked } from './capture.mjs';

const html = `<!doctype html><html><style>body{margin:0}section{height:13000px;background:linear-gradient(#fff,#ddd)}</style>
<div id="badge" style="position:absolute;left:900px;top:300px;width:120px;height:120px;background:conic-gradient(#c33,#fc8,#c33)"></div>
<div id="screen" style="position:absolute;left:100px;top:700px;width:500px;height:320px;background:#8cf"></div>
<section></section>
<script>var t0=performance.now();(function f(){var a=(performance.now()-t0)/250*1.5;
document.getElementById('badge').style.transform='rotate('+a.toFixed(3)+'deg)';
var k=Math.max(0,Math.min(1,scrollY/900));document.getElementById('screen').style.transform='perspective(900px) rotateX('+(40*(1-k)).toFixed(3)+'deg)';
requestAnimationFrame(f)})()</script></html>`;

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
await page.setContent(html); await page.waitForTimeout(500);
const t = Date.now();
const n = await scrollLinked(page);
const secs = (Date.now() - t) / 1000;
const got = await page.evaluate(() => ['screen', 'badge'].map((id) => document.getElementById(id).getAttribute('data-pv-scroll')));
await browser.close();
assert.ok(got[0], `the screen that tilts with the scroll is kept (${n}, ${secs.toFixed(0)} s)`);
const pts = JSON.parse(got[0]);
assert.ok(/^matrix3d/.test(pts[0][1]) && pts.some((p) => p[1] === 'none' || /^matrix3d\(1, 0, 0, 0, 0, 1, 0, 0,/.test(p[1])), 'from tilted to flat: ' + got[0].slice(0, 200));
assert.equal(got[1], null, 'the badge that turns by itself is not tied to the scroll');
assert.ok(secs < 150, `without waiting five seconds at every place (${secs.toFixed(0)} s)`);
console.log(`scroll linked restless: ok (${secs.toFixed(0)} s)`);
process.exit(0);
