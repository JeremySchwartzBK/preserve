// A carousel stepped with the arrow keys that puts each slide's picture in as the slide comes up (slick with lazy
// pictures: Little Howdy's phone rows, Shopify round 3, 2026-12-11). A gallery that adds elements as it moves can't be
// recorded as it goes, so it is stepped through once to build it, walked back, and recorded again with everything in
// place: as for one moved by arrows. Left unrecorded, swiping it did nothing in the copy.
// Usage: node test-slick-keys-builds.mjs   (needs Playwright's Chromium)
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch } = await import('./lib.mjs');
const { recordGalleries } = await import('./capture.mjs');
const slides = Array.from({ length: 6 }, (_, i) => `<div class="slick-slide" data-index="${i}" style="flex:0 0 300px"><div class="card">Card ${i + 1}</div></div>`).join('');
const html = `<!doctype html><html><head><style>body{margin:0;height:3000px}.slick-slider{position:relative;margin:600px 40px;width:300px}.slick-list{overflow:hidden}.slick-track{display:flex;transition:transform .3s}.card{height:200px;border:1px solid #888}</style></head><body>
<section class="shopify-section" id="shopify-section-row"><div class="slick-slider slick-initialized"><div class="slick-list"><div class="slick-track" style="transform:translate3d(0px,0,0)">${slides}</div></div></div></section>
<script>
var g=document.querySelector('.slick-slider'),t=g.querySelector('.slick-track'),i=0;
function fill(n){var s=t.children[n];if(s&&!s.querySelector('i')){s.querySelector('.card').appendChild(document.createElement('i'))}}
function go(n){i=Math.max(0,Math.min(5,n));t.style.transform='translate3d('+(-300*i)+'px,0,0)';fill(i)}
go(0);
g.addEventListener('keydown',function(e){if(e.keyCode===39)go(i+1);if(e.keyCode===37)go(i-1)});
var x0=null;g.addEventListener('pointerdown',function(e){x0=e.clientX});addEventListener('pointerup',function(e){if(x0!==null&&e.clientX-x0<-40)go(i+1);x0=null});
</script></body></html>`;
const b = await launch();
try {
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await p.setContent(html);
  const all = (await recordGalleries(p, { watchMs: 1500 })).filter((x) => x.kind === 'slick-slider');
  const r = all[all.length - 1];
  assert.ok(r, 'the carousel is found');
  assert.equal(r.how, 'keys'); assert.ok(!r.skip, `recorded: ${r.skip}`);
  assert.ok(r.steps >= 5, `steps ${r.steps}`);
  assert.equal(await p.evaluate(() => document.querySelectorAll('.card i').length), 6, 'every slide was built');
  assert.equal(await p.evaluate(() => document.querySelector('.slick-track').style.transform), 'translate3d(0px, 0px, 0px)', 'put back on its first slide');
  console.log('slick keys builds: ok');
} finally { await b.close(); }
process.exit(0);
