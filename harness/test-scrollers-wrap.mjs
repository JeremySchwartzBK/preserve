// A slideshow in a scrolling box that changes every few seconds, watched from a moment when it stands on its last
// slide: the first move seen is the one back to the first slide. That move did not count as one of the two that
// give the rhythm, the watch ended there, and the row was saved as one that does not play by itself: Tilezone's
// hero on phones, whose copy then stood on one slide while the live one went on, held at other widths (Shopify
// working set, 2026-12-25). The move back now counts, and the watch goes on to the next one.
// Made-up page: three slides, a change every 5 s, standing on the last slide when the watch begins.
// Usage: node test-scrollers-wrap.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
process.env.PRESERVE_PLATFORM = 'shopify';
const { recordScrollers } = await import('./scrollers.mjs');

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
  const b = await run('rowWrapCounts,rowMovesTwice');
  assert.ok(!(b.list && b.list[0] && b.list[0].auto), 'both rules off: not seen to play, as before: ' + JSON.stringify(b.list));
  // A row that is nudged on once and then stands still for good does not play (Steeltown Garage's product row).
  const NUDGE = PAGE.replace(/<script>.*<\/script>/s, `<script>setTimeout(function(){document.getElementById('show').scrollTo({left:900})},4500)</script>`);
  assert.notEqual(NUDGE, PAGE);
  const [c, d] = [await run(null, NUDGE), await run('rowMovesTwice', NUDGE)];
  assert.ok(!(c.list && c.list[0] && c.list[0].auto), 'moved once: not one that plays: ' + JSON.stringify(c.list));
  assert.ok(d.list && d.list[0] && d.list[0].auto, 'the rule off: read as playing, as before: ' + JSON.stringify(d.list));
  console.log('scrollers wrap: ok');
} finally { await browser.close(); }
