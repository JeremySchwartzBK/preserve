// A headline split into letters that each brighten as the page scrolls (Tarakshlaw's 133 letters, a Webflow site,
// 2026-12-25) had sixty of them recorded, the cap, and the rest stayed dim in the copy. Past the sixty, up to 240 more
// parts of a kind already taken are recorded (capture.mjs scrollLinked, PRESERVE_OFF=scrollAlikeMore).
// Usage: node test-scroll-linked-alike-more.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'any';
const { launch } = await import('./lib.mjs');
const { scrollLinked } = await import('./capture.mjs');

const html = `<!doctype html><html><style>body{margin:0}section{height:1400px}.char{display:inline-block;font:20px sans-serif}</style>
<section></section><section><h2>${'<div class="char">a</div>'.repeat(120)}</h2></section><section></section><section></section>
<script>var cs=document.querySelectorAll('.char');
function f(){var y=scrollY;cs.forEach(function(c,i){var k=Math.max(0,Math.min(1,(y-600-i*4)/300));c.style.opacity=(0.2+0.8*k).toFixed(3)})}
addEventListener('scroll',f);f()</script></html>`;

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
const run = async (h = html) => { await page.setContent(h); await scrollLinked(page); return page.evaluate(() => document.querySelectorAll('.char[data-pv-scroll]').length); };
const on = await run();
process.env.PRESERVE_OFF = "scrollAlikeMore,scrollMoversPast";
const off = await run();
delete process.env.PRESERVE_OFF;
// (2026-12-25, MobilityLab, Webflow) A paragraph split by a script into 311 letters, each with its number in its class
// name ("gsap_split_letter36"), thin letters among them: of one kind all the same, every i and l counts, and the run
// may pass three hundred. PRESERVE_OFF=scrollAlikeAll
const html2 = html.replace(/<h2>.*<\/h2>/, '<h2>' + Array.from({ length: 320 }, (_, i) => `<div class="char char${i}">${i % 4 ? 'a' : 'i'}</div>`).join('') + '</h2>').replace('(y-600-i*4)', '(y-600-i*1.5)');
const on2 = await run(html2);
process.env.PRESERVE_OFF = 'scrollAlikeAll';
const off2 = await run(html2);
delete process.env.PRESERVE_OFF;
await browser.close();
assert.equal(on, 120, 'every letter that brightens as you scroll is recorded: ' + on);
assert.ok(off <= 60, 'switch off: the sixty cap, as before: ' + off);
assert.equal(on2, 320, 'numbered letters, thin ones too, are all recorded: ' + on2);
assert.ok(off2 < 250, 'that switch off: as before: ' + off2);
console.log('scroll-linked alike more: ok');
