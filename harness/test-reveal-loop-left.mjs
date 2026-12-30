// A part a script keeps moving at a steady pace (apear.nl's wheel of words, turned by GSAP for as long as the page is
// open; Webflow thread, 2026-12-25) was read frame by frame as it came into view and kept as an entrance of four
// seconds: the copy played it once and the wheel stood still. A part still moving after four seconds is no entrance;
// one that comes in and stops still is. With PRESERVE_OFF=revealLoopsLeft the wheel is read as one again.
// Usage: node test-reveal-loop-left.mjs
import http from 'node:http';
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'any';
const { launch, sleep } = await import('./lib.mjs');
const { scrollReveals } = await import('./capture.mjs');

const live = `<!doctype html><style>body{margin:0}.gap{height:1600px}.box{height:200px;margin:20px;background:#36c}</style>
<div class="gap"></div><div class="box" id="wheel" style="transform:translateY(0)"></div><div class="box" id="card" style="opacity:0"></div><div class="gap"></div>
<script>var w=document.getElementById('wheel'),c=document.getElementById('card'),go=0,t0;
new IntersectionObserver(function(es){es.forEach(function(x){if(!x.isIntersecting)return;if(x.target===w&&!go){go=1;t0=performance.now();(function f(){w.style.transform='translateY('+(-((performance.now()-t0)*0.06)%100).toFixed(2)+'px)';requestAnimationFrame(f)})()}
if(x.target===c&&!c.__on){c.__on=1;var s=performance.now();(function g(){var k=Math.min(1,(performance.now()-s)/600);c.style.opacity=String(k);if(k<1)requestAnimationFrame(g)})()}})},{threshold:0}).observe(w);
new IntersectionObserver(function(es){es.forEach(function(x){if(x.isIntersecting&&!c.__on){c.__on=1;var s=performance.now();(function g(){var k=Math.min(1,(performance.now()-s)/600);c.style.opacity=String(k);if(k<1)requestAnimationFrame(g)})()}})},{threshold:0}).observe(c);</script>`;
// A Swiper slideshow that plays by itself: the slide whose turn comes grows. That is no entrance (Sharge's quotes
// stayed large, several at once; 2026-12-29); one that fades in as the section is reached still is.
const slider = `<!doctype html><style>body{margin:0}.gap{height:1600px}.swiper-wrapper{display:flex}.swiper-slide{width:100px;height:200px;margin:20px;background:#36c;transform:scale(.9);transition:transform .3s}.swiper-slide-active{transform:scale(1.1)}#fade{opacity:0;transform:none;transition:opacity .4s}#fade.in{opacity:1}#dot{display:block;width:10px;height:10px;background:#c33;transition:width .3s}#dot::after{content:"";display:block;height:10px;width:0;background:#000;opacity:0;transition:opacity .3s,width 1s}#dot.on{width:50px}#dot.on::after{opacity:1;width:100%}</style>
<div class="gap"></div><div class="swiper swiper-initialized"><span class="swiper-pagination-bullet" id="dot"></span><div class="swiper-wrapper"><div class="swiper-slide swiper-slide-active"></div><div class="swiper-slide" id="turn"></div><div class="swiper-slide" id="fade"></div></div></div><div class="gap"></div>
<script>var b=document.querySelector('.swiper'),go=0;b.swiper={autoplay:{running:true},params:{autoplay:{enabled:true,delay:3000}}};
new IntersectionObserver(function(es){es.forEach(function(x){if(!x.isIntersecting||go)return;go=1;document.getElementById('fade').className+=' in';setTimeout(function(){b.querySelector('.swiper-slide-active').classList.remove('swiper-slide-active');document.getElementById('turn').classList.add('swiper-slide-active');document.getElementById('dot').classList.add('on')},150)})}).observe(b);</script>`;
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(q.url === '/slider' ? slider : live); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const browser = await launch();
const run = async () => {
  const page = await browser.newPage({ viewport: { width: 400, height: 800 } });
  await page.goto(`http://127.0.0.1:${srv.address().port}/`, { waitUntil: 'load' }); await sleep(300);
  await scrollReveals(page);
  const r = await page.evaluate(() => ({ wheel: !!document.getElementById('wheel').getAttribute('data-pv-reveal'), out: !!document.getElementById('wheel').__pvLoopOut, card: !!document.getElementById('card').getAttribute('data-pv-reveal') }));
  await page.close(); return r;
};
try {
  const on = await run();
  assert.ok(on.card, 'the card that fades in and stops is kept: ' + JSON.stringify(on));
  assert.ok(!on.wheel && on.out, 'the wheel that keeps turning is not, and is left as a motion that goes on: ' + JSON.stringify(on));
  process.env.PRESERVE_OFF = 'revealLoopsLeft';
  const off = await run();
  assert.ok(!off.out, 'with the switch off it is read as an entrance again (the test sees what it means to): ' + JSON.stringify(off));
  const slides = async (off) => {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const page = await browser.newPage({ viewport: { width: 400, height: 800 } });
    await page.goto(`http://127.0.0.1:${srv.address().port}/slider`, { waitUntil: 'load' }); await sleep(300); await scrollReveals(page);
    const r = await page.evaluate(() => ['turn', 'fade', 'dot'].map((i) => document.getElementById(i).hasAttribute('data-pv-reveal'))); await page.close(); return r;
  };
  assert.deepEqual(await slides(), [false, true, false], 'a slide growing at its turn is no entrance, nor is its dot, one fading in is');
  assert.deepEqual(await slides('revealNotTurn'), [true, true, false], 'the rule off: both are');
  assert.deepEqual(await slides('revealNotDot'), [false, true, true], 'without the rule for dots (Koiyu, 2026-12-30) the dot is one');
  console.log('reveal loop left: ok');
} finally { await browser.close(); srv.close(); }
