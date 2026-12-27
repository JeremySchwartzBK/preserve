// A page whose script rewrites the style of many parts as it scrolls, without changing how they look (Pluto's countdown
// figures and labels, a Framer site), had the scroll-effect recorder take sixty of those first, and the cards that rise
// into place as you scroll were never looked at: the copy held them low (custom-built sites, round 7, 2026-12-24).
// Parts seen changing on the walk down now go first (capture.mjs scrollLinked, PRESERVE_OFF=scrollLookFirst).
// Usage: node test-scroll-linked-many.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'any';
const { launch } = await import('./lib.mjs');
const { scrollLinked } = await import('./capture.mjs');

const html = `<!doctype html><html><style>body{margin:0}section{height:1400px}.n{display:block;height:20px;width:200px}#card{display:block;height:300px;width:300px;background:#36c}</style>
<section>${'<b class="n">0</b>'.repeat(80)}</section>
<section><i id="card"></i></section><section></section><section></section>
<script>var ns=document.querySelectorAll('.n'),c=document.getElementById('card'),cnt=0;
function f(){var y=scrollY;cnt++;ns.forEach(function(n,i){n.style.color=(cnt+i)%2?'rgb(0,0,0)':'rgb(0,0,1)'});c.style.transform='translateY('+Math.max(0,Math.min(128,(2200-y)/4)).toFixed(2)+'px)'}
addEventListener('scroll',f);f()</script></html>`;

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
const run = async () => { await page.setContent(html); await scrollLinked(page); return page.evaluate(() => document.getElementById('card').getAttribute('data-pv-scroll')); };
const on = await run();
// (scrollMoversPast is switched off with it: that rule records a piece past the sixtieth once it is seen to move on the
// walk down, which the card is, so "as before" needs both off)
process.env.PRESERVE_OFF = 'scrollLookFirst,scrollMoversPast';
const off = await run();
delete process.env.PRESERVE_OFF;
await browser.close();
assert.ok(on, 'the card that rises as you scroll is recorded');
assert.equal(off, null, 'switch off: it comes after the sixty and is passed over, as before');
console.log('scroll-linked-many: ok');
