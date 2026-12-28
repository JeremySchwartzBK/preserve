// A row the browser itself scrolls sideways is left to the browser. Hikeep's product rows are "slider-element" boxes
// with overflow auto and snap points; on a phone their arrows are hidden and a finger moves them. The row recorder
// found no arrows there, the slideshow recorder then took each row by its name (a class moving from card to card as
// it scrolled read as slides), and the copy's player took the finger's drag for itself: the rows could no longer be
// swiped on a phone (drag-lost and gallery-drag-broken).
// (Shopify round 5, 2026-12-26).
// Usage: node test-gallery-native-row-stays.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch } = await import('./lib.mjs');
const { recordGalleries } = await import('./capture.mjs');

const SITE = `<script id="site">
var row = document.querySelector('.slider'), cards = [].slice.call(row.children);
function mark() { var k = Math.round(row.scrollLeft / 260); cards.forEach(function (c, j) { c.className = 'card' + (j === k ? ' selected' : ''); }); }
row.addEventListener('scroll', mark);
document.querySelector('.slider-next').onclick = function () { row.scrollBy({ left: 260 }); };
document.querySelector('.slider-prev').onclick = function () { row.scrollBy({ left: -260 }); };
</script>`;
const html = `<!doctype html><body style="margin:0"><div id="shopify-section-row" class="shopify-section" style="position:relative;width:390px">
<div class="slider" style="display:flex;gap:10px;width:390px;height:300px;overflow-x:auto;scroll-snap-type:x mandatory">
${Array.from({ length: 7 }, (_, j) => `<div class="card${j ? '' : ' selected'}" style="flex:0 0 250px;height:280px;scroll-snap-align:start;background:hsl(${j * 50},55%,60%)"><img alt="" width="250" height="200" src="data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=="></div>`).join('')}
</div>
<button class="slider-prev" aria-label="Previous" style="position:absolute;left:0;top:130px">&lt;</button><button class="slider-next" aria-label="Next" style="position:absolute;right:0;top:130px">&gt;</button>
</div><div style="height:900px"></div>${SITE}</body>`;

// A slideshow set to fade keeps its slides one over the other in the same kind of box and never scrolls it: it is a
// slideshow still. Yellowbox's hero (three slides fading every six seconds, with arrows) was passed over by the rule
// above, nothing recorded it, and the copy's hero stood still with dead arrows (Shopify round 5, 2026-12-26).
const FADE = `<!doctype html><body style="margin:0"><div id="shopify-section-hero" class="shopify-section" style="position:relative;width:800px">
<div class="slideshow" style="position:relative;display:grid;width:800px;height:400px;overflow-x:auto;scroll-snap-type:x mandatory">
${Array.from({ length: 3 }, (_, j) => `<div class="slide${j ? '' : ' is-active'}" style="grid-area:1/1;width:800px;height:400px;transition:opacity .3s;opacity:${j ? 0 : 1};background:hsl(${j * 110},55%,55%)"><img alt="" width="800" height="300" src="data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=="><i style="position:absolute;left:2300px;top:0;width:10px;height:1px"></i></div>`).join('')}
</div>
<button class="slideshow-next" aria-label="Next" style="position:absolute;right:0;top:180px">&gt;</button><button class="slideshow-prev" aria-label="Previous" style="position:absolute;left:0;top:180px">&lt;</button>
</div><div style="height:900px"></div><script>
var sl = [].slice.call(document.querySelectorAll('.slide')), k = 0;
function go(d) { k = (k + d + sl.length) % sl.length; sl.forEach(function (c, j) { c.className = 'slide' + (j === k ? ' is-active' : ''); c.style.opacity = j === k ? 1 : 0; }); }
document.querySelector('.slideshow-next').onclick = function () { go(1); }; document.querySelector('.slideshow-prev').onclick = function () { go(-1); };
</script></body>`;

const b = await launch();
try {
  const run = async (off) => {
    process.env.PRESERVE_OFF = off;
    const page = await b.newPage({ viewport: { width: 390, height: 760 } });
    await page.setContent(html); await page.waitForTimeout(300);
    const out = await recordGalleries(page, { watchMs: 1200, maxSteps: 10, maxMs: 40000 });
    const marked = await page.evaluate(() => !!document.querySelector('[data-pv-gal]'));
    await page.close();
    return { out, marked };
  };
  const on = await run('');
  assert.ok(!on.marked, 'a row the browser scrolls is not taken as a slideshow: ' + JSON.stringify(on.out).slice(0, 300));
  const off = await run('nativeRowStays');
  assert.ok(off.marked, 'with the rule off it is taken as before: ' + JSON.stringify(off.out).slice(0, 300));
  const fade = async (off) => {
    process.env.PRESERVE_OFF = off;
    const page = await b.newPage({ viewport: { width: 1000, height: 760 } });
    await page.setContent(FADE); await page.waitForTimeout(300);
    const wide = await page.evaluate(() => { const e = document.querySelector('.slideshow'); return e.scrollWidth > e.clientWidth + 40; });
    const out = await recordGalleries(page, { watchMs: 1200, maxSteps: 10, maxMs: 40000 });
    const marked = await page.evaluate(() => !!document.querySelector('[data-pv-gal]'));
    await page.close();
    return { out, marked, wide };
  };
  const f1 = await fade('');
  assert.ok(f1.wide, 'the test box is wider inside than it shows');
  assert.ok(f1.marked, 'slides that fade one over the other in such a box are a slideshow: ' + JSON.stringify(f1.out).slice(0, 300));
  const f0 = await fade('nativeRowStacked');
  assert.ok(!f0.marked, 'with nativeRowStacked off it is passed over as before: ' + JSON.stringify(f0.out).slice(0, 300));
  process.env.PRESERVE_OFF = '';
  console.log('native row stays: ok');
} finally { await b.close(); }
