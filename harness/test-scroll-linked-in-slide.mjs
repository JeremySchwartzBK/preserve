// A part inside one of a gallery's slides that moves as the page scrolls (Group1's pictures, which drift within their
// cards as the page goes by; on the phone the cards are the slides of a slider, which the capture marks as a gallery)
// is recorded by the scroll-effect recorder (capture.mjs scrollLinked). Everything inside a gallery was passed over as
// the gallery's own, and the copy's pictures stood still (Webflow working set, 2026-12-23). The gallery's own rows and
// slides are still passed over. With PRESERVE_OFF=scrollInSlides the picture is passed over as before.
// Usage: node test-scroll-linked-in-slide.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'any';
const { launch } = await import('./lib.mjs');
const { scrollLinked } = await import('./capture.mjs');

const html = `<!doctype html><html><style>body{margin:0}section{height:1400px}.card{height:400px;overflow:hidden;background:#eee}#pic{display:block;height:300px;width:300px;background:#36c}</style>
<section></section>
<section><div id="gal" data-pv-gal="1"><div id="row" data-pv-gi="0"><div id="slide" data-pv-gi="0"><div class="card"><i id="pic"></i></div></div></div></div></section>
<section></section><section></section>
<script>function f(){var y=scrollY,p=document.getElementById('pic'),r=document.getElementById('row');p.style.transform='translate3d(0px,'+(Math.max(-75,Math.min(40,(y-1400)/8))).toFixed(2)+'px,0px)';r.style.transform='translate3d('+(-(y%3))+'px,0px,0px)'}
addEventListener('scroll',f);f()</script></html>`;

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
const run = async () => { await page.setContent(html); await scrollLinked(page); return page.evaluate(() => ['pic', 'row'].map((i) => document.getElementById(i).getAttribute('data-pv-scroll'))); };
const [pic, row] = await run();
process.env.PRESERVE_OFF = 'scrollInSlides';
const [off] = await run();
delete process.env.PRESERVE_OFF;
await browser.close();
assert.ok(pic, 'the picture that drifts inside a slide is recorded');
assert.equal(row, null, "the gallery's own row is still left to the gallery");
assert.equal(off, null, 'switch off: passed over, as before');
console.log('scroll-linked-in-slide: ok');
