// A carousel that is only ever dragged: no arrows, no dots that step it, no timer, and no answer to the arrow keys
// (SoccerMaxx's product cards each hold a Flickity carousel whose theme turns keys and arrows off, Shopify round 2).
// The recorder steps it the way a visitor does, with a drag of the pointer across it, one slide per drag, and puts
// it back on its first slide, so the copy's drag has a path to follow. Every platform but Squarespace.
// Usage: node test-carousel-drag.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch } = await import('./lib.mjs');
const { recordGalleries } = await import('./capture.mjs');
const slides = Array.from({ length: 4 }, (_, i) => `<div class="slide" style="flex:0 0 1200px"><div class="card">Card ${i + 1}</div></div>`).join('');
const html = `<!doctype html><html><head><style>body{margin:0;height:3000px}.reviews-slider{margin:600px 40px;width:1200px}.view{overflow:hidden}.track{display:flex;transition:transform .3s}.card{height:200px;border:1px solid #888;margin:0 8px}</style></head><body>
<section class="shopify-section" id="shopify-section-cards"><div class="reviews-slider"><div class="view"><div class="track" style="transform:translateX(0px)">${slides}</div></div></div></section>
<script>
var v=document.querySelector('.view'),t=v.querySelector('.track'),i=0;
function go(n){i=Math.max(0,Math.min(3,n));t.style.transform='translateX('+(-1200*i)+'px)'}
var x0=null;v.addEventListener('pointerdown',function(e){x0=e.clientX});addEventListener('pointerup',function(e){if(x0!==null){if(e.clientX-x0<-40)go(i+1);else if(e.clientX-x0>40)go(i-1)}x0=null});
</script></body></html>`;
const b = await launch();
try {
  const rec = async (on, page = html) => {
    const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
    await p.setContent(page);
    const r = (await recordGalleries(p, { watchMs: 1500, ...(on ? {} : { anyKeys: false }) })).find((x) => x.kind === 'reviews-slider');
    const at = await p.evaluate(() => document.querySelector('.track').style.transform);
    await p.close(); return [r, at];
  };
  const [r, at] = await rec(true);
  assert.ok(r, 'the carousel is found');
  assert.equal(r.how, 'drag'); assert.ok(!r.skip, `recorded: ${r.skip}`);
  assert.equal(r.steps, 4, `steps ${r.steps}`);
  assert.equal(at, 'translateX(0px)', 'put back on its first slide');
  assert.equal((await rec(false))[0].how, 'none', 'without the rule it has no way to move');
  // Arrows that are in the page but hidden and switched off (Splide rows on The Essential's phone layout, Shopify
  // held-back stores, 2026-12-23): pressing them changes nothing, and the row is stepped by drags all the same.
  const hidden = html.replace('<div class="view">', '<button class="splide__arrow splide__arrow--prev" aria-label="Previous slide" style="display:none">&lt;</button><button class="splide__arrow splide__arrow--next" aria-label="Next slide" style="display:none">&gt;</button><div class="view">');
  const [h] = await rec(true, hidden);
  assert.equal(h.how, 'drag', 'hidden arrows: ' + JSON.stringify(h)); assert.equal(h.steps, 4, `steps ${h.steps}`);
  process.env.PRESERVE_OFF = 'dragHiddenArrows';
  const [h0] = await rec(true, hidden); delete process.env.PRESERVE_OFF;
  assert.ok(h0.how !== 'drag' && !(h0.steps > 1), 'without the rule the hidden arrow is pressed and nothing is recorded: ' + JSON.stringify(h0));
  // The drag that puts the row back after the first try is lost while the slider is busy (The Essential's Bestsellers,
  // Shopify working set, 2026-12-26): the row must still be recorded from its first slide and saved on it.
  const busy = html.replace('function go(n){', 'var lost=0;function go(n){if(n<i&&!lost){lost=1;return}');
  const [q, qAt] = await rec(true, busy);
  assert.equal(q.steps, 4, `a lost drag back: steps ${q.steps}`); assert.equal(qAt, 'translateX(0px)', 'a lost drag back: still put back on its first slide');
  process.env.PRESERVE_OFF = 'dragBackAgain';
  const [q0, q0At] = await rec(true, busy); delete process.env.PRESERVE_OFF;
  assert.ok(q0.steps === 3 && q0At !== 'translateX(0px)', 'without the rule it is recorded from its second slide: ' + JSON.stringify([q0, q0At]));
  // The first drag on goes two slides and the drag back only one (its New Arrivals row, 2026-12-27).
  const [u, uAt] = await rec(true, html.replace('function go(n){', 'var far=0;function go(n){if(n>i&&!far){far=1;n++}'));
  assert.equal(u.steps, 4, `a drag back that falls short: steps ${u.steps}`); assert.equal(uAt, 'translateX(0px)', 'and it still stands on its first slide');
  // A plain grid of cards, each with a small carousel of its own (SoccerMaxx's Latest Drops, 2026-12-27): the grid is
  // no slideshow, and every card is saved on its first picture.
  const card = '<div class="c"><div class="track" style="transform:translateX(0px)">' + '<div class="slide"><div class="card">Photo</div></div>'.repeat(3) + '</div></div>';
  const grid = `<!doctype html><html><head><style>body{margin:0;height:3000px}.product-slider{margin:600px 40px;width:1200px;display:grid;grid-template-columns:repeat(4,1fr)}.c{overflow:hidden}.track{display:flex}.slide{flex:0 0 100%}.card{height:200px}</style></head><body>
<section class="shopify-section" id="shopify-section-grid"><div class="product-slider reviews-slider">${card.repeat(4)}</div></section><script>
document.querySelectorAll('.c').forEach(function(v){var t=v.firstChild,i=0,x0=null;v.addEventListener('pointerdown',function(e){x0=e.clientX});addEventListener('pointerup',function(e){if(x0!==null&&Math.abs(e.clientX-x0)>40){i=(i+(e.clientX<x0?1:2))%3;t.style.transform='translateX('+(-300*i)+'px)'}x0=null})});
</script></body></html>`;
  const cards = async (off) => { if (off) process.env.PRESERVE_OFF = off; const p = await b.newPage({ viewport: { width: 1440, height: 900 } }); await p.setContent(grid); await recordGalleries(p, { watchMs: 1500 }); const t = await p.evaluate(() => [...document.querySelectorAll('.track')].map((e) => e.style.transform)); await p.close(); delete process.env.PRESERVE_OFF; return t; };
  const own = await cards(), was = await cards('dragOwnRow');
  assert.ok(own.every((t) => t === 'translateX(0px)'), 'every card on its first picture: ' + own.join());
  assert.ok(was.some((t) => t !== 'translateX(0px)'), 'without the rule some card is left on another picture: ' + was.join());
  console.log('carousel drag: ok');
} finally { await b.close(); }
