// A carousel whose track is moved with a style written in the stylesheet's custom properties: "translate3d(calc(-1 *
// (var(--slide-width) + var(--gutter))), 0, 0)". The copy's own stylesheet carries no custom properties, so the
// recorded style moved nothing there: neither arrows nor a swipe moved DLG's product rows (a Blaze slider; Shopify
// working set, 2026-12-23). The recorded styles carry each variable's value as text. Not on Squarespace.
// Usage: node test-gallery-step-vars.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch } = await import('./lib.mjs');
const { recordGalleries } = await import('./capture.mjs');
const slides = Array.from({ length: 6 }, (_, i) => `<div class="slide"><div class="card">Item ${i + 1}</div></div>`).join('');
const html = `<!doctype html><html><head><style>:root{--gutter:min(16px,3.2vmin)}body{margin:0;height:2000px}.row-slider{margin:200px 40px;width:1200px;position:relative}.view{overflow:hidden}
.track{display:flex;gap:var(--gutter);--slide-width:calc((100% - (3 - 1) * var(--gutter)) / 3);transition:transform .2s}.slide{flex:0 0 var(--slide-width)}.card{height:200px;border:1px solid #888}</style></head><body>
<section class="shopify-section" id="shopify-section-row"><div class="row-slider"><div class="view"><div class="track" style="--shown: 3; transform: translate3d(0px, 0px, 0px);">${slides}</div></div>
<button class="prev" aria-label="Previous slide">&lt;</button><button class="next" aria-label="Next slide">&gt;</button></div></section>
<script>
var t=document.querySelector('.track'),i=0;
function go(n){i=Math.max(0,Math.min(3,n));t.style.transform=i?'translate3d(  calc( 0px + -'+i+' * (var(--slide-width) + var(--gutter)) * var(--unit, 1)),0px,0px)':'translate3d(0px, 0px, 0px)'}
document.querySelector('.next').onclick=function(){go(i+1)};document.querySelector('.prev').onclick=function(){go(i-1)};
</script></body></html>`;
const b = await launch();
try {
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await p.setContent(html);
  const r = (await recordGalleries(p, { watchMs: 1500 })).find((x) => x.kind === 'row-slider');
  assert.ok(r && r.steps >= 3, 'the carousel is recorded: ' + JSON.stringify(r));
  const styles = await p.evaluate(() => JSON.parse(document.querySelector('[data-pv-gal]').getAttribute('data-pv-gal')).steps.map((s) => s.map((x) => x[1]).find((y) => /translate3d/.test(y))));
  if ((process.env.PRESERVE_OFF || '').split(',').includes('galleryStepVars')) { assert.ok(/var\(--slide-width\)/.test(styles[1]), 'switched off: the variables stay'); console.log('gallery step vars: off'); process.exit(0); }
  assert.ok(!/var\(--slide-width\)|var\(--gutter\)/.test(styles.join(' ')), 'no stylesheet variable is left in a recorded style: ' + styles[1]);
  assert.ok(/100%/.test(styles[1]) && /3\.2vmin/.test(styles[1]), 'each is written out as text, a share of the width staying a share: ' + styles[1]);
  assert.ok(/--shown: 3/.test(styles[1]), 'a variable the style sets itself is kept');
  assert.ok(/\* 1\)/.test(styles[1]) && !/--unit/.test(styles[1]), 'one with no value takes its fallback: ' + styles[1]);
  // In a page with none of those variables, the recorded style moves the track as far as the live page moved it.
  const live = await p.evaluate(async () => { document.querySelector('.next').click(); await new Promise((r) => setTimeout(r, 400)); return Math.round(document.querySelector('.slide').getBoundingClientRect().left); });
  const c = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await c.setContent(`<!doctype html><style>body{margin:0}.row{margin:200px 40px;width:1200px;overflow:hidden}.track{display:flex;gap:16px}.slide{flex:0 0 389.33px;height:50px}</style><div class="row"><div class="track">${'<div class="slide"></div>'.repeat(6)}</div></div>`);
  const copy = await c.evaluate((st) => { const t = document.querySelector('.track'); t.setAttribute('style', st); return Math.round(document.querySelector('.slide').getBoundingClientRect().left); }, styles[1]);
  assert.ok(Math.abs(copy - live) <= 2, `the track sits where the live one does after one step: ${copy} for ${live}`);
  console.log('gallery step vars: ok');
} finally { await b.close(); }
process.exit(0);
