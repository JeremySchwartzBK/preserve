// A slideshow in a scrolling box that changes every few seconds, watched from a moment when it stands on its last
// slide: the first move seen is the one back to the first slide. That move did not count as one of the two that
// give the rhythm, the watch ended there, and the row was saved as one that does not play by itself: Tilezone's
// hero on phones, whose copy then stood on one slide while the live one went on, held at other widths (Shopify
// working set, 2026-12-25). The move back now counts, and the watch goes on to the next one.
// Made-up page: three slides, a change every 5 s, standing on the last slide when the watch begins.
// Also a playing announcement line above a row that never moves. Usage: node test-scrollers-wrap.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
process.env.PRESERVE_PLATFORM = 'shopify';
const { recordScrollers, sidesByName } = await import('./scrollers.mjs');
{ // Two messages turning by a timer: "next" pressed on the second goes round to the first (Steeltown Garage's phone).
  const m = (button, name, by, x = {}) => ({ box: 0, button, name, by, step: 300, ...x });
  const by = (l) => sidesByName(l).map((x) => [x.by, !!x.loop].join());
  assert.deepEqual(by([m(1, 'b carousel-prev Previous Announcement', 'n:-1'), m(2, 'b carousel-next Next Announcement', 'n:-1')]), ['n:-1,false', 'n:1,true'], 'next went round the end');
  assert.deepEqual(by([m(1, 'b carousel-prev Previous', 'n:1'), m(2, 'b carousel-next Next', 'n:1')]), ['n:-1,true', 'n:1,false'], 'previous went round the start');
  assert.deepEqual(by([m(1, 'prev', 'n:-2'), m(2, 'next', 'n:2'), m(3, 'swiper-prev-next next', 'n:-1'), m(4, 'next', 'n:-1', { rtl: 1 }), m(5, 'preview', 'n:1')]), ['n:-2,false', 'n:2,false', 'n:-1,false', 'n:-1,false', 'n:1,false'], 'arrows that go the way they say, or say both, or in a right-to-left row, stay');
  process.env.PRESERVE_OFF = 'arrowSides'; assert.deepEqual(by([m(2, 'next', 'n:-1')]), ['n:-1,false'], 'rule off'); delete process.env.PRESERVE_OFF;
}

const PAGE = `<!doctype html><html><head><style>body{margin:0}
.show{display:flex;overflow-x:auto;scroll-snap-type:x mandatory;width:900px;scrollbar-width:none}.show>*{flex:0 0 900px;height:300px;scroll-snap-align:start}
</style></head><body>
<div id="wrap" style="width:900px"><div class="show" id="show"><div style="background:#246"></div><div style="background:#a63"></div><div style="background:#3a6"></div></div></div>
<div style="height:1500px"></div>
<script>(function(){var s=document.getElementById('show'),i=2;s.scrollLeft=1800;
setInterval(function(){i=(i+1)%3;s.scrollTo({left:i*900,behavior:'auto'})},5000)})();</script>
</body></html>`;

const browser = await chromium.launch({ executablePath: process.env.PRESERVE_CHROMIUM || undefined });
try {
  const run = async (off, html = PAGE) => {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
    await page.setContent(html); await page.waitForTimeout(1500);   // on the last slide, the move back still to come
    const rec = await recordScrollers(page, {});
    await page.close(); delete process.env.PRESERVE_OFF; return rec;
  };
  const a = await run();
  assert.ok(a.list && a.list[0] && a.list[0].auto, 'the row is recorded as one that plays by itself: ' + JSON.stringify(a));
  assert.ok(Math.abs(a.list[0].auto - 5000) <= 250, 'its rhythm is the time between the move back and the next move: ' + JSON.stringify(a.list));
  assert.equal(a.list[0].autoBy, 'n:1', 'and it goes one slide at a time: ' + JSON.stringify(a.list));
  const b = await run('rowWrapCounts');
  assert.ok(!(b.list && b.list[0] && b.list[0].auto), 'the rule off: not seen to play, as before: ' + JSON.stringify(b.list));
  // A one-line announcement row that plays, above a row of products that never moves: the rhythm is the bar's, though
  // the bar is numbered after the products (Steeltown Garage, 2026-12-28).
  const BAR = PAGE.replace('<div id="wrap"', `<section style="display:flex"><button aria-label="Previous Announcement" style="width:26px;height:26px"></button><div class="bar show" id="bar" style="width:450px">${[1, 2, 3].map((i) => `<div style="flex:0 0 450px;height:30px">Message ${i}</div>`).join('')}</div><button aria-label="Next Announcement" style="width:26px;height:26px"></button></section><div id="wrap"`)
    .replace(/<script>.*<\/script>/s, `<script>(function(){var s=document.getElementById('bar'),i=0;setInterval(function(){i=(i+1)%3;s.scrollTo({left:i*450})},4000)})();</script>`);
  const c = await run(null, BAR), of = (k) => (c.list || []).find((x) => x.kind === k);
  assert.ok(of('div.bar') && Math.abs(of('div.bar').auto - 4000) <= 250, 'the bar is recorded as playing: ' + JSON.stringify(c.list));
  assert.ok(!of('div.show')?.auto, 'the still row below is not: ' + JSON.stringify(c.list));
  console.log('scrollers wrap: ok');
} finally { await browser.close(); }
