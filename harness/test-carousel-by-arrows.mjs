// A carousel that nothing names but its arrows: an app's row (reviews, an Instagram feed) in boxes with names of the
// app's own, a "previous" and a "next" button beside a single row of like cards, the buttons wired by onclick
// (Judge.me on Contourkin, Instafeed on Alias Mae; Shopify round 4, 2026-12-22). The recorder never saw it, the arrows
// were kept as one-off presses and the copy's row did not go round. The smallest box that holds both arrows and such a
// row is now a gallery. A grid in several rows with "next page" under it is not. Every platform but Squarespace.
// Usage: node test-carousel-by-arrows.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch } = await import('./lib.mjs');
const { recordGalleries } = await import('./capture.mjs');
const cards = Array.from({ length: 6 }, (_, i) => `<div class="xq-card" style="flex:0 0 300px;height:200px">Review ${i + 1}</div>`).join('');
const tiles = Array.from({ length: 8 }, (_, i) => `<div class="tile">Product ${i + 1}</div>`).join('');
const html = `<!doctype html><html><head><style>body{margin:0;height:4000px}.xq-app{margin:500px 40px 0;width:900px}.xq-view{overflow:hidden}.xq-track{display:flex;transition:transform .2s}
.grid{display:grid;grid-template-columns:repeat(4,200px);gap:10px;margin:300px 40px 0}.tile{height:200px;background:#ddd}</style></head><body>
<section class="shopify-section" id="shopify-section-reviews"><div class="xq-app"><div class="xq-view"><div class="xq-track" style="transform:translateX(0px)">${cards}</div></div>
<div class="xq-arrows"><button aria-label="Previous review" onclick="xqGo(-1)">‹</button><button aria-label="Next review" onclick="xqGo(1)">›</button></div></div></section>
<section class="shopify-section" id="shopify-section-grid"><div class="pager"><div class="grid">${tiles}</div><button aria-label="Previous page" onclick="void 0">‹</button><button aria-label="Next page" onclick="void 0">›</button></div></section>
<script>var i=0;function xqGo(d){i=(i+d+4)%4;document.querySelector('.xq-track').style.transform='translateX('+(-300*i)+'px)'}</script></body></html>`;
const b = await launch();
try {
  const rec = async (env) => {
    if (env) process.env.PRESERVE_OFF = env; else delete process.env.PRESERVE_OFF;
    const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
    await p.setContent(html);
    const all = await recordGalleries(p, { watchMs: 1500 });
    const at = await p.evaluate(() => document.querySelector('.xq-track').style.transform);
    await p.close(); return [all, at];
  };
  const [all, at] = await rec('');
  const r = all.find((x) => x.kind === 'xq-app');
  assert.ok(r, 'the row is found by its arrows: ' + JSON.stringify(all));
  assert.equal(r.how, 'arrow'); assert.ok(r.steps >= 4 && r.stop === 'repeats', `it goes round: ${JSON.stringify(r)}`);
  assert.equal(at, 'translateX(0px)', 'put back on its first card');
  assert.ok(!all.some((x) => x.kind === 'pager'), 'a grid with page buttons is not a carousel: ' + JSON.stringify(all));
  const [off] = await rec('arrowRows');
  assert.ok(!off.some((x) => x.kind === 'xq-app'), 'without the rule it is not seen');
  console.log('carousel by arrows: ok');
} finally { await b.close(); }
