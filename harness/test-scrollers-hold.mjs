// A slideshow in a scrolling box that changes every few seconds and waits while the pointer rests on it (Dawn's
// slideshow, most themes'). The recorder used to watch 6.5 s, and one move in that time says only when the watching
// began: Tilezone's hero, every 5 s on the live store, was saved as "every 2 s", and the copy's kept changing under
// the pointer, also right after its arrow was pressed (Shopify held-back stores, 2026-12-23). On other platforms the
// recorder now waits for a second move, tries the row with the pointer resting on it, and the player waits likewise.
// Made-up page: three slides, a change every 6 s, none while the pointer is on the slideshow.
// Usage: node test-scrollers-hold.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
process.env.PRESERVE_PLATFORM = 'shopify';
const { recordScrollers, SCROLLER_SCRIPT } = await import('./scrollers.mjs');

const PAGE = `<!doctype html><html><head><style>body{margin:0}
.show{display:flex;overflow-x:auto;scroll-snap-type:x mandatory;width:900px;scrollbar-width:none}.show>*{flex:0 0 900px;height:300px;scroll-snap-align:start}
</style></head><body>
<div id="wrap" style="width:900px"><div class="show" id="show"><div style="background:#246"></div><div style="background:#a63"></div><div style="background:#3a6"></div></div></div>
<div style="height:1500px"></div>
<script>(function(){var s=document.getElementById('show'),w=document.getElementById('wrap'),i=0,over=false;w.addEventListener('mouseenter',function(){over=true});w.addEventListener('mouseleave',function(){over=false});
setInterval(function(){if(over)return;i=(i+1)%3;s.scrollTo({left:i*900,behavior:'auto'})},6000)})();</script>
</body></html>`;

const browser = await chromium.launch({ executablePath: process.env.PRESERVE_CHROMIUM || undefined });
try {
  const run = async (off) => {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
    await page.setContent(PAGE); await page.waitForTimeout(3000);   // the watch begins part way through a wait
    const rec = await recordScrollers(page, {});
    const html = await page.evaluate(() => { document.querySelectorAll('script').forEach((s) => s.remove()); document.getElementById('show').scrollLeft = 0; return '<!doctype html>' + document.documentElement.outerHTML; });
    await page.close(); delete process.env.PRESERVE_OFF;
    const copy = await browser.newPage({ viewport: { width: 1200, height: 800 } });
    await copy.setContent(html.replace('</body>', SCROLLER_SCRIPT + '</body>'));
    const at = () => copy.evaluate(() => Math.round(document.getElementById('show').scrollLeft / 900));
    // Pointer resting on the slideshow for one and a half of its waits, then off it for the same.
    const ms = ((rec.list && rec.list[0] && rec.list[0].auto) || 2000) * 1.5;
    await copy.mouse.move(450, 150, { steps: 3 }); const a0 = await at(); await copy.waitForTimeout(ms); const a1 = await at();
    await copy.mouse.move(1100, 700, { steps: 3 }); await copy.waitForTimeout(ms); const a2 = await at();
    await copy.close(); return { rec, stayed: a0 === a1, went: a2 !== a1 };
  };
  const a = await run();
  assert.ok(a.rec.list && a.rec.list[0], 'the row is recorded: ' + JSON.stringify(a.rec));
  assert.ok(Math.abs(a.rec.list[0].auto - 6000) <= 250, 'the time between two moves is its rhythm: ' + JSON.stringify(a.rec.list));
  assert.equal(a.rec.list[0].hold, 1, 'it waits under the pointer: ' + JSON.stringify(a.rec.list));
  assert.ok(a.stayed, 'the copy waits while the pointer rests on it'); assert.ok(a.went, 'and goes on once the pointer has left');
  const b = await run('rowSecondMove,rowHoverHold');
  assert.ok(!(b.rec.list && b.rec.list[0]) || b.rec.list[0].auto !== 6000, 'one move alone gave another rhythm, or none: ' + JSON.stringify(b.rec.list));
  assert.ok(!(b.rec.list && b.rec.list[0]) || !b.rec.list[0].hold, 'and no waiting was learned');
  console.log('scrollers hold: ok');
} finally { await browser.close(); }
