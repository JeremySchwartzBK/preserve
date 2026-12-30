// A part inside one of a gallery's slides that moves as the page scrolls (Group1's pictures, which drift within their
// cards as the page goes by; on the phone the cards are the slides of a slider, which the capture marks as a gallery)
// is recorded by the scroll-effect recorder (capture.mjs scrollLinked). Everything inside a gallery was passed over as
// the gallery's own, and the copy's pictures stood still (Webflow working set, 2026-12-23). The gallery's own rows and
// slides are still passed over. With PRESERVE_OFF=scrollInSlides the picture is passed over as before.
// A slide of a Swiper slideshow that plays by itself is left to the slideshow too, while a picture inside it that drifts
// with the page is still recorded (Bumbede's last slide was kept shown over the others, 2026-12-27; with
// PRESERVE_OFF=scrollNotSwiperTurns it is recorded as before).
// Usage: node test-scroll-linked-in-slide.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'any';
const { launch } = await import('./lib.mjs');
const { scrollLinked } = await import('./capture.mjs');

const html = `<!doctype html><html><style>body{margin:0}section{height:1400px}.card{height:400px;overflow:hidden;background:#eee}#pic,#in{display:block;height:300px;width:300px;background:#36c}</style>
<section></section>
<section><div id="gal" data-pv-gal="1"><div id="row" data-pv-gi="0"><div id="slide" data-pv-gi="0"><div class="card"><i id="pic"></i></div></div></div></div></section>
<section><div id="sw" class="swiper-initialized"><div class="swiper-wrapper"><div id="turn" class="card"><i id="in"></i></div></div></div></section><section></section>
<script>document.getElementById('sw').swiper=SWIPER;
function f(){var y=scrollY,p=document.getElementById('pic'),r=document.getElementById('row');p.style.transform='translate3d(0px,'+(Math.max(-75,Math.min(40,(y-1400)/8))).toFixed(2)+'px,0px)';r.style.transform='translate3d('+(-(y%3))+'px,0px,0px)';document.getElementById('turn').style.opacity=Math.max(0,Math.min(1,(y-2000)/600)).toFixed(3);document.getElementById('in').style.transform='translate3d(0px,'+(Math.max(-75,Math.min(40,(y-2800)/8))).toFixed(2)+'px,0px)'}
addEventListener('scroll',f);f()</script></html>`;

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
const OWN = "{params:{autoplay:{delay:5000}},autoplay:{running:true}}", FADE = "{params:{autoplay:{enabled:false},effect:'fade'},autoplay:{running:false}}";
const run = async (sw = OWN) => { await page.setContent(html.replace('SWIPER', sw)); await scrollLinked(page); return page.evaluate(() => ['pic', 'row', 'turn', 'in'].map((i) => document.getElementById(i).getAttribute('data-pv-scroll'))); };
const [pic, row, turn, inside] = await run();
const [, , themeTurn] = await run(FADE);
process.env.PRESERVE_OFF = 'scrollInSlides';
const [off] = await run();
process.env.PRESERVE_OFF = 'scrollNotSwiperTurns';
const [, , turnOff] = await run();
process.env.PRESERVE_OFF = 'scrollCorners';
const [plain] = await run();
delete process.env.PRESERVE_OFF;
await browser.close();
assert.ok(pic, 'the picture that drifts inside a slide is recorded');
const near = (p, y) => JSON.parse(p).some((q) => Math.abs(q[0] - y) < 6);
assert.ok(near(pic, -600) && near(pic, 320) && !near(plain, -600) && !near(plain, 320), 'where the drift starts and ends between two stops, those places are read too (scroll-corners.mjs)');
assert.equal(row, null, "the gallery's own row is still left to the gallery");
assert.equal(off, null, 'switch off: passed over, as before');
assert.equal(turn, null, 'the slide of a slideshow that plays by itself is left to the slideshow');
assert.equal(themeTurn, null, 'nor one the theme turns on its own timer, fading');
assert.ok(inside, 'a picture that drifts inside that slide is recorded');
assert.ok(turnOff, 'switch off: the slide is recorded, as before');
console.log('scroll-linked-in-slide: ok');
