// A page whose smooth-scrolling library names the page itself while it scrolls (Lenis puts "lenis-scrolling" on <html>):
// the scroll-effect recorder (capture.mjs scrollLinked) leaves out pieces inside a band named for scrolling, and took
// the whole page for one, so no effect on such a page was recorded. Two cards that fade in as they come up were saved
// hidden and stayed a blank band on a phone copy (Webflow held-back run, 2026-12-11). A band of the page's own that is
// named so is still left out.
// Usage: node test-scroll-linked-lenis.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { scrollLinked } from './capture.mjs';

const html = `<!doctype html><html class="lenis"><style>body{margin:0}section{height:1400px}.card{height:300px;background:#8cf}</style>
<section></section>
<section><div class="card" id="c1" style="opacity:0">Card</div></section>
<section><div class="logos-scrolling"><div class="card" id="c2" style="opacity:0">Band</div></div></section>
<section></section>
<script>var t;function f(){document.documentElement.classList.add('lenis-scrolling');clearTimeout(t);t=setTimeout(function(){document.documentElement.classList.remove('lenis-scrolling')},400);
['c1','c2'].forEach(function(id){var e=document.getElementById(id),y=e.getBoundingClientRect().top;e.style.opacity=String(Math.min(1,Math.max(0,(600-y)/200)))})}
addEventListener('scroll',f);f()</script></html>`;

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
await page.setContent(html);
await scrollLinked(page);
const got = await page.evaluate(() => ['c1', 'c2'].map((id) => document.getElementById(id).getAttribute('data-pv-scroll')));
await browser.close();
assert.ok(got[0], 'the card on a page named "lenis-scrolling" is recorded');
const pts = JSON.parse(got[0]);
assert.ok(pts.some((p) => p[2] < 0.05) && pts.some((p) => p[2] > 0.95), `it goes from hidden to shown (${got[0]})`);
assert.equal(got[1], null, 'a piece inside a band of the page named for scrolling is still left out');
console.log('scroll-linked-lenis: ok');
