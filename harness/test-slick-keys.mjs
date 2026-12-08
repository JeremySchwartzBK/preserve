// A slick carousel with no arrows of its own that a visitor drags (gap row 131: SuperCLEAN's Google reviews row, a
// React widget that draws its own arrow icons afresh on every move). The recorder steps it with slick's arrow keys,
// ignores the redrawn arrows, and finds that a swipe moves it, so the copy's swipe does too.
// Usage: node test-slick-keys.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { recordGalleries } from './capture.mjs';
const slides = Array.from({ length: 8 }, (_, i) => `<div class="slick-slide" data-index="${i}" style="width:300px"><div class="card">Review ${i + 1}</div></div>`).join('');
const html = `<!doctype html><html><head><style>body{margin:0;height:3000px}.slick-slider{position:relative;margin:600px 40px;width:1200px}.slick-list{overflow:hidden}.slick-track{display:flex;width:2400px;transition:transform .3s}.card{height:200px;border:1px solid #888;margin:0 8px}</style></head><body>
<div class="sqs-block code-block" id="block-reviews"><div class="slick-slider slick-initialized"><div class="slick-list"><div class="slick-track" style="transform:translate3d(0px,0,0)">${slides}</div></div><div class="arrows"></div></div></div>
<script>
var g=document.querySelector('.slick-slider'),t=g.querySelector('.slick-track'),i=0;
function go(n){i=Math.max(0,Math.min(4,n));t.style.transform='translate3d('+(-300*i)+'px,0,0)';
  g.querySelector('.arrows').innerHTML=(i>0?'<div class="prev"><svg><path d="M0 0"/></svg></div>':'')+'<div class="next"><svg><path d="M0 0"/></svg></div>';}
go(0);
g.addEventListener('keydown',function(e){if(e.keyCode===39)go(i+1);if(e.keyCode===37)go(i-1)});
var x0=null;g.addEventListener('pointerdown',function(e){x0=e.clientX});addEventListener('pointerup',function(e){if(x0!==null&&e.clientX-x0<-40)go(i+1);x0=null});
</script></body></html>`;
const b = await launch();
try {
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await p.setContent(html);
  const r = (await recordGalleries(p, { watchMs: 1500 })).find((x) => x.kind === 'slick-slider');
  assert.ok(r, 'the carousel is found');
  assert.equal(r.how, 'keys'); assert.ok(!r.skip, `recorded: ${r.skip}`);
  assert.ok(r.steps >= 4, `steps ${r.steps}`);
  assert.equal(r.swipe, true, 'a swipe moves it');
  assert.equal(await p.evaluate(() => document.querySelector('.slick-track').style.transform), 'translate3d(0px, 0px, 0px)', 'put back on its first slide');
  console.log('slick keys: ok');
} finally { await b.close(); }
