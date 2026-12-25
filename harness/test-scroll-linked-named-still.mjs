// A Framer page writes its font and text colours as named values ("--framer-font-family: …") on every line of text, and
// redraws them as it scrolls without changing them. Parts with named values went first in the scroll-effect recorder,
// so Sully's 135 lines of text took every place and its customer-story film, which grows to full width as you scroll,
// was never looked at: the copy kept it small (custom-built sites, round 8, 2026-12-24). Named values that never change
// on the walk down now count for nothing (capture.mjs scrollLinked, PRESERVE_OFF=scrollNamedChanged); a part whose named
// value does change still goes first.
// Usage: node test-scroll-linked-named-still.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'any';
const { launch } = await import('./lib.mjs');
const { scrollLinked } = await import('./capture.mjs');

const html = `<!doctype html><html><style>body{margin:0}section{height:1400px}.n{display:block;height:20px;width:200px;color:var(--c)}#card{display:block;height:300px;width:300px;background:#36c}#win{display:block;height:200px;width:300px;background:#c63;clip-path:inset(0 var(--w) 0 0)}</style>
<section>${'<b class="n">0</b>'.repeat(80)}</section>
<section><i id="card"></i><i id="win"></i></section><section></section><section></section>
<script>var ns=document.querySelectorAll('.n'),c=document.getElementById('card'),w=document.getElementById('win');
function f(){var y=scrollY;ns.forEach(function(n){n.setAttribute('style','--c:rgb(0,0,0);--font:Inter')});c.style.transform='scale('+(0.78+Math.max(0,Math.min(0.22,(y-800)/4000))).toFixed(3)+')';w.style.setProperty('--w',Math.max(0,Math.min(100,(2400-y)/8)).toFixed(1)+'px')}
addEventListener('scroll',f);f()</script></html>`;

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
const run = async () => { await page.setContent(html); await scrollLinked(page); return page.evaluate(() => ['card', 'win'].map((id) => !!document.getElementById(id).getAttribute('data-pv-scroll'))); };
const [card, win] = await run();
// (scrollMoversPast is switched off with it: that later rule records a piece past the sixtieth once it is seen to
// move on the walk down, which the card is, so "as before" needs both off)
process.env.PRESERVE_OFF = 'scrollNamedChanged,scrollMoversPast';
const [cardOff] = await run();
delete process.env.PRESERVE_OFF;
await browser.close();
assert.ok(card, 'the card that grows as you scroll is recorded');
assert.ok(win, 'a part whose named value changes as you scroll is still recorded');
assert.equal(cardOff, false, 'switch off: the eighty lines of text take every place and the card is passed over, as before');
console.log('scroll-linked-named-still: ok');
