// A carousel with dots only (no arrows, no timer) that a visitor drags, and that answers the left and right keys only
// while its own focusable part has the keyboard (Flickity: Besame Cosmetics' reviews row, Shopify round 2). The
// recorder finds that part, steps the carousel with the keys and puts it back, so the copy's drag has a path to
// follow. Every platform but Squarespace for now.
// And with a pop-up on the page whose guard takes the keyboard back whenever anything outside it is given it (the
// sign-up pop-up on Besame's phone page, hidden by us but still guarding: the carousel went unrecorded there).
// Usage: node test-carousel-keys.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch } = await import('./lib.mjs');
const { recordGalleries } = await import('./capture.mjs');
const slides = Array.from({ length: 4 }, (_, i) => `<div class="slide" style="flex:0 0 1200px"><div class="card">Review ${i + 1}</div></div>`).join('');
const html = `<!doctype html><html><head><style>body{margin:0;height:3000px}.reviews-slider{margin:600px 40px;width:1200px}.view{overflow:hidden}.track{display:flex;transition:transform .3s}.card{height:200px;border:1px solid #888;margin:0 8px}</style></head><body>
<section class="shopify-section" id="shopify-section-reviews"><div class="reviews-slider"><div class="view" tabindex="0"><div class="track" style="transform:translateX(0px)">${slides}</div></div></div></section>
<script>
var v=document.querySelector('.view'),t=v.querySelector('.track'),i=0;
function go(n){i=(n+4)%4;t.style.transform='translateX('+(-1200*i)+'px)'}
v.addEventListener('keydown',function(e){if(document.activeElement!==v)return;if(e.keyCode===39)go(i+1);if(e.keyCode===37)go(i-1)});
var x0=null;v.addEventListener('pointerdown',function(e){x0=e.clientX});addEventListener('pointerup',function(e){if(x0!==null&&e.clientX-x0<-40)go(i+1);x0=null});
</script><div id="pop" tabindex="-1" aria-modal="true" style="position:fixed;left:0;top:0;width:10px;height:10px;opacity:0"></div>
<script>window.guard=function(){var pop=document.getElementById('pop');document.addEventListener('focusin',function(e){if(!pop.contains(e.target))pop.focus()})}</script></body></html>`;
const b = await launch();
try {
  const rec = async (anyKeys, guard) => {
    const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
    await p.setContent(html);
    if (guard) await p.evaluate(() => window.guard());
    const r = (await recordGalleries(p, { watchMs: 1500, ...(anyKeys ? {} : { anyKeys: false }) })).find((x) => x.kind === 'reviews-slider');
    const at = await p.evaluate(() => document.querySelector('.track').style.transform);
    await p.close(); return [r, at];
  };
  const [r, at] = await rec(true);
  assert.ok(r, 'the carousel is found');
  assert.equal(r.how, 'keys'); assert.ok(!r.skip, `recorded: ${r.skip}`);
  assert.ok(r.steps >= 4, `steps ${r.steps}`);
  assert.equal(r.swipe, true, 'a swipe moves it');
  assert.equal(at, 'translateX(0px)', 'put back on its first slide');
  assert.equal((await rec(false))[0].how, 'none', 'without the rule it has no way to move');
  const [g] = await rec(true, true);
  assert.equal(g.how, 'keys', 'recorded although a pop-up guards the keyboard'); assert.ok(g.steps >= 4, `steps ${g.steps}`);
  console.log('carousel keys: ok');
} finally { await b.close(); }
