// A page whose smooth-scrolling library names the page itself while it scrolls (Lenis puts "lenis-scrolling" on <html>):
// the scroll-effect recorder (capture.mjs scrollLinked) leaves out pieces inside a band named for scrolling, and took
// the whole page for one, so no effect on such a page was recorded. Two cards that fade in as they come up were saved
// hidden and stayed a blank band on a phone copy (Webflow held-back run, 2026-12-11). A band of the page's own that is
// named so is still left out. A blur that clears with the fade is recorded with it (Kelly's service cards).
// Usage: node test-scroll-linked-lenis.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { scrollLinked } from './capture.mjs';
import { SCROLL_FX_SCRIPT } from './build.mjs';

const html = `<!doctype html><html class="lenis"><style>body{margin:0}section{height:1400px}.card{height:300px;background:#8cf}</style>
<section></section>
<section><div class="card" id="c1" style="opacity:0">Card</div></section>
<section><div class="logos-scrolling"><div class="card" id="c2" style="opacity:0">Band</div></div></section>
<section></section>
<script>var t;function f(){document.documentElement.classList.add('lenis-scrolling');clearTimeout(t);t=setTimeout(function(){document.documentElement.classList.remove('lenis-scrolling')},400);
['c1','c2'].forEach(function(id){var e=document.getElementById(id),y=e.getBoundingClientRect().top;var k=Math.min(1,Math.max(0,(600-y)/200));e.style.opacity=String(k);e.style.filter='blur('+(8*(1-k)).toFixed(2)+'px)'})}
addEventListener('scroll',f);f()</script></html>`;

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
await page.setContent(html);
await scrollLinked(page);
const got = await page.evaluate(() => ['c1', 'c2'].map((id) => document.getElementById(id).getAttribute('data-pv-scroll')));
// The copy: the page as saved at the top (card hidden and blurred), the site's script gone, ours in its place.
const saved = await page.evaluate(() => { document.querySelectorAll('script').forEach((s) => s.remove()); return document.documentElement.outerHTML; });
await page.setContent('<!doctype html>' + saved.replace('</body>', SCROLL_FX_SCRIPT + '</body>'));
const lookAt = async (y) => { await page.evaluate((y) => scrollTo(0, y), y); await page.waitForTimeout(300); return page.evaluate(() => { const cs = getComputedStyle(document.getElementById('c1')); return [+cs.opacity, cs.filter]; }); };
const top = await lookAt(0), there = await lookAt(1400);
await browser.close();
assert.ok(got[0], 'the card on a page named "lenis-scrolling" is recorded');
const pts = JSON.parse(got[0]);
assert.ok(pts.some((p) => p[2] < 0.05) && pts.some((p) => p[2] > 0.95), `it goes from hidden to shown (${got[0]})`);
assert.ok(pts.some((p) => p[3] > 7) && pts.some((p) => p[2] > 0.95 && p[3] === 0), `its blur clears as it shows (${got[0]})`);
assert.ok(top[0] < 0.05 && /blur\([78]/.test(top[1]), `in the copy the card starts hidden and blurred (${top})`);
assert.ok(there[0] > 0.95 && there[1] === 'none', `and is shown sharp once scrolled to (${there})`);
assert.equal(got[1], null, 'a piece inside a band of the page named for scrolling is still left out');
console.log('scroll-linked-lenis: ok');
