// A slideshow that plays by itself is not a press's doing. Detour Coffee's hero (Slick, on a timer) moved on as the
// recorder pressed the header box: the slides' tabindex marks were taken for what the press does, the whole header
// became "a press", and every link in it, the search icon first, left the copy without the "snapshot" note
// (Shopify round 3). A real toggle beside it is still recorded. Usage: node test-acts-slideshow-noise.mjs
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
process.env.PRESERVE_PLATFORM = 'shopify';
const { LISTEN_INIT, recordInteractions } = await import('./interact.mjs');

// The slideshow steps a moment after any press anywhere (standing in for its timer landing on the press). Like
// Detour's theme, a press on the header also writes aria-expanded="false" on a closed panel: nothing to see.
const SITE = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}
#hdr{height:70px;background:#343;cursor:pointer}#hdr a{color:#fd3}#panel{display:none;height:100px;background:#3a6}#panel.open{display:block}
#tog{width:120px;height:44px}.slide{height:60px;width:400px;display:none}.slide[tabindex="0"]{display:block}#row.on{transform:translateX(-300px)}</style></head><body>
<div id="hdr"><a id="lnk" href="/search">Search</a></div>
<button id="tog">More</button><div id="panel">Hello there</div>
<div id="show" data-pv-gal='{"id":0,"auto":8000,"steps":[]}'>${[0, 1, 2].map((j) => `<div class="slide" tabindex="${j ? -1 : 0}" style="background:hsl(${j * 90},50%,60%)">Slide ${j + 1}</div>`).join('')}</div>
<div id="sw" class="swiper swiper-initialized">${[0, 1, 2].map((j) => `<div class="sl" aria-hidden="${j > 0}" style="height:30px">Card ${j + 1}</div>`).join('')}</div>
<button id="arrow" data-pv-gal-next="1" style="width:60px;height:44px">Next</button><div id="row" style="width:900px;height:200px;background:#c84" data-pv-gal='{"id":1,"auto":0,"steps":[]}'>Row</div>
<script>
document.getElementById('arrow').addEventListener('click', function () { document.getElementById('row').classList.toggle('on'); });
document.getElementById('tog').addEventListener('click', function () { document.getElementById('panel').classList.toggle('open'); });
document.getElementById('hdr').addEventListener('click', function () { document.getElementById('panel').setAttribute('aria-expanded', 'false'); });
document.getElementById('sw').swiper = { params: { autoplay: { enabled: true, delay: 4000 } } };
var sws = [].slice.call(document.querySelectorAll('.sl'));
var i = 0, sl = [].slice.call(document.querySelectorAll('.slide'));
addEventListener('pointerdown', function () { setTimeout(function () { i = (i + 1) % 3; sl.forEach(function (e, j) { e.setAttribute('tabindex', j === i ? '0' : '-1'); }); sws.forEach(function (e, j) { e.setAttribute('aria-hidden', String(j !== i)); }); }, 150); }, true);
</script></body></html>`;

const browser = await launch();
try {
 for (const off of [false, true]) {
  if (off) process.env.PRESERVE_OFF = 'galArrowsPlayed,swiperSelf';
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
  await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
  await ctx.addInitScript(LISTEN_INIT);
  const page = await ctx.newPage();
  await page.goto('https://site.test/'); await sleep(500);
  const rec = await recordInteractions(page, 'desktop');
  const got = await page.evaluate(() => ({ tog: document.getElementById('tog').hasAttribute('data-pv-at'), hdr: document.getElementById('hdr').outerHTML.slice(0, 200), marked: !!document.querySelector('#hdr[data-pv-at], #hdr[data-pv-actc], #hdr [data-pv-actc]') }));
  assert.ok(got.tog, 'the real toggle is recorded: ' + JSON.stringify(rec));
  assert.equal(got.marked, false, 'the header box is not a press: ' + got.hdr + ' ' + JSON.stringify(rec));
  // Nor are the slides of a Swiper that plays by itself part of what the toggle does (Sharge's phone menu, 2026-12-29).
  assert.equal(await page.evaluate(() => !!document.querySelector('#sw [data-pv-at]')), off, off ? 'the rule off: the slides are kept with the press' : 'the slides are left out of the press');
  // An arrow that stands outside its slideshow has the slideshow's player: recorded as a press too, the two moved the
  // row together (Dorina's phone rows, 2026-12-27).
  assert.equal(await page.evaluate(() => document.getElementById('arrow').hasAttribute('data-pv-at')), off, off ? 'the rule off: the arrow is recorded as a press' : 'the arrow is left to the slideshow');
  await ctx.close();
 }
  console.log('acts slideshow noise: ok');
} finally { await browser.close(); }
process.exit(0);
