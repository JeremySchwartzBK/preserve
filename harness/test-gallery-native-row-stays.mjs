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
  console.log('native row stays: ok');
} finally { await b.close(); }
