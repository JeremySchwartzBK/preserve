// A product card whose own picture row moves on by one as the pointer comes onto the card and back by one as it
// leaves, counting from where the row stands and going round at the ends (a store theme's cards). The row recorder's
// drag put the row back at its first picture while the pointer was still on the card; the pointer's leaving then took
// it "back" from the first picture round to the last, and the row was left there: the hover recorded afterwards began
// from the wrong picture, and Vino Disco's copy showed a card's last picture under the pointer (Shopify round 5,
// 2026-12-26). The recorder now leaves each row where it found it. With PRESERVE_OFF=rowsBackHome it does not.
// Usage: node test-scrollers-back-home.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch } = await import('./lib.mjs');
const { recordScrollers } = await import('./scrollers.mjs');

const PAGE = `<!doctype html><html><head><style>body{margin:0}
.card{width:300px;margin:40px}.row{display:flex;overflow-x:scroll;scroll-snap-type:x mandatory;width:300px;scrollbar-width:none;cursor:grab}.row>*{flex:0 0 300px;height:300px;scroll-snap-align:start}
</style></head><body>
<div class="card" id="card"><div class="row" id="row"><div style="background:#246"></div><div style="background:#a63"></div><div style="background:#3a6"></div></div></div>
<div style="height:1500px"></div>
<script>(function(){var c=document.getElementById('card'),r=document.getElementById('row');
function go(d){var i=Math.round(r.scrollLeft/300);i=(i+d+3)%3;r.scrollTo({left:i*300,behavior:'auto'})}
c.addEventListener('pointerenter',function(){go(1)});c.addEventListener('pointerleave',function(){go(-1)});
var down=null;r.addEventListener('mousedown',function(e){down=[e.clientX,r.scrollLeft];e.preventDefault()});
addEventListener('mousemove',function(e){if(down){r.style.scrollSnapType='none';r.scrollLeft=down[1]-(e.clientX-down[0])}});
addEventListener('mouseup',function(){if(down){down=null;r.style.scrollSnapType=''}})})();</script>
</body></html>`;

const browser = await launch();
try {
  const run = async (off) => {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
    await page.setContent(PAGE); await page.waitForTimeout(500);
    const rec = await recordScrollers(page, { watchMs: 1500 });
    await page.mouse.move(0, 0); await page.waitForTimeout(400);
    const x = await page.evaluate(() => Math.round(document.getElementById('row').scrollLeft));
    // And the card's own answer to the pointer from there, as the hover recorder will see it.
    await page.mouse.move(190, 190, { steps: 3 }); await page.waitForTimeout(300);
    const hov = await page.evaluate(() => Math.round(document.getElementById('row').scrollLeft));
    await page.close(); delete process.env.PRESERVE_OFF;
    return { drag: rec.drag, x, hov };
  };
  const on = await run();
  assert.ok(on.drag >= 1, 'the row is found to take a drag (the test sees what it means to): ' + JSON.stringify(on));
  assert.equal(on.x, 0, 'the row is left at its first picture: ' + JSON.stringify(on));
  assert.equal(on.hov, 300, 'and the pointer then brings the second picture, as on arrival');
  const off = await run('rowsBackHome');
  assert.notEqual(off.x, 0, 'with the rule off the row is left moved on (the test sees what it means to): ' + JSON.stringify(off));
  // A carousel the site moves itself (a transform on a list that could also scroll): the recorder presses its
  // "next" arrow to see whether the row scrolls, the list steps on instead, and the press is undone with the back
  // arrow, for the page and for the site's own count. With PRESERVE_OFF=arrowOwnUndo it was left a step in.
  const OWN = `<!doctype html><html><head><style>body{margin:0}.wrap{width:800px;margin:60px;position:relative}.view{overflow:hidden}
.list{overflow-x:scroll;white-space:nowrap;transition:transform .3s;scrollbar-width:none}.list>*{display:inline-block;width:25%;height:200px}.pager{position:absolute;top:-34px;width:28px;height:28px;background:#000;cursor:pointer}</style></head><body>
<div class="wrap"><span class="summary-carousel-pager-prev pager" role="button" aria-label="Previous" style="right:40px"></span><span class="summary-carousel-pager-next pager" role="button" aria-label="Next" style="right:0"></span>
<div class="view"><div class="list" id="list" style="transform: translateX(0%);">${Array.from({ length: 12 }, (_, i) => `<div style="background:hsl(${i * 30},60%,60%)"></div>`).join('')}</div></div></div><div style="height:1500px"></div>
<script>var at=0;function go(d){at=Math.max(0,Math.min(2,at+d));document.getElementById('list').style.transform='translateX('+(-100*at)+'%)'}
document.querySelector('.summary-carousel-pager-next').addEventListener('click',function(){go(1)});document.querySelector('.summary-carousel-pager-prev').addEventListener('click',function(){go(-1)})</script></body></html>`;
  const own = async (off) => {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
    await page.setContent(OWN); await page.waitForTimeout(400);
    await recordScrollers(page, { watchMs: 1500, drag: false }); await page.waitForTimeout(500);
    const end = await page.evaluate(() => [document.getElementById('list').style.transform, window.at]);
    await page.close(); delete process.env.PRESERVE_OFF; return end;
  };
  assert.deepEqual(await own(), ['translateX(0%)', 0], 'the carousel is left on its first cards, page and site alike');
  assert.equal((await own('arrowOwnUndo'))[1], 1, 'with the rule off it is left a step in (the test sees what it means to)');
  console.log('rows are left where the recorder found them: ok');
} finally { await browser.close(); }
