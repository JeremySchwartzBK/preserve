// A row that goes round: its back arrow, pressed at the start, lands on the last item, and its forward arrow at the
// end lands on the first. The capture finds both arrows and that the row goes round, and the copy's player does the
// same (Horizon's product pictures: the back arrow was saved as a jump of four items forward and the forward arrow
// was never found, so both did nothing in the copy after one press; Shopify round 2, 2026-12-10).
// Usage: node test-scroller-loop.mjs
import assert from 'node:assert/strict';
import http from 'node:http';
import { chromium } from 'playwright';
import { recordScrollers, SCROLLER_SCRIPT } from './scrollers.mjs';
import { REPLICA_SCRIPT } from './build.mjs';

// The "theme": the back arrow comes first in the page; going round the start it slides a little, stands still for a
// moment, then jumps to the far end, as Horizon's does. The arrows sit inside the card's link, as Horizon's do: the
// copy's "links are disabled" note must leave them to our player.
const PAGE = `<!doctype html><style>body{margin:0}
.row{display:flex;overflow-x:auto;scroll-snap-type:x mandatory;width:300px;scrollbar-width:none}
.row>*{flex:0 0 300px;height:300px;scroll-snap-align:start}button{width:40px;height:40px}
</style><div style="height:200px"></div>
<div class="shopify-section" id="shopify-section-list"><a class="card" href="/products/mug" style="display:block">
<button class="control control--previous" id="prev">&lt;</button><button class="control control--next" id="next">&gt;</button>
<div class="row" id="row">${[1, 2, 3, 4, 5].map((i) => `<div style="background:hsl(${i * 60},60%,80%)">${i}</div>`).join('')}</div>
</a></div><div style="height:900px"></div>
<script>
const row = document.getElementById('row'), W = 300, max = () => row.scrollWidth - row.clientWidth;
const snap = (on) => { row.style.scrollSnapType = on ? '' : 'none'; }, put = (x) => row.scrollTo({ left: x, behavior: 'instant' });
document.getElementById('next').onclick = () => { if (row.scrollLeft >= max() - 2) { snap(0); put(max() - 30); setTimeout(() => { put(0); snap(1); }, 380); } else row.scrollBy({ left: W, behavior: 'smooth' }); };
document.getElementById('prev').onclick = () => { if (row.scrollLeft <= 2) { snap(0); put(30); setTimeout(() => put(2), 150); setTimeout(() => { put(max()); snap(1); }, 420); } else row.scrollBy({ left: -W, behavior: 'smooth' }); };
</script>`;

const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
const live = await browser.newPage({ viewport: { width: 1200, height: 800 } });
await live.setContent(PAGE);
const rec = await recordScrollers(live, { drag: false });
assert.equal(rec.arrows, 2, `both arrows found (${JSON.stringify(rec)})`);
const marks = await live.evaluate(() => ({ row: JSON.parse(document.getElementById('row').getAttribute('data-pv-scr')), next: document.getElementById('next').getAttribute('data-pv-scr-by'), prev: document.getElementById('prev').getAttribute('data-pv-scr-by'), x: document.getElementById('row').scrollLeft }));
assert.equal(marks.row.loop, 1, 'the row is known to go round');
assert.equal(marks.prev, marks.row.id + ':n:-1', 'the back arrow is one item back, not four forward');
assert.equal(marks.next, marks.row.id + ':n:1');
assert.equal(marks.x, 0, 'the row is back at its start');

const html = await live.evaluate(() => { for (const s of document.querySelectorAll('script')) s.remove(); return '<!doctype html>' + document.documentElement.outerHTML; });
const copy = await browser.newPage({ viewport: { width: 1200, height: 800 } });
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(q.url === '/' ? html.replace('</body>', SCROLLER_SCRIPT + REPLICA_SCRIPT + '</body>') : '<title>Away</title>away'); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const home = `http://127.0.0.1:${srv.address().port}/`;
await copy.goto(home);
const x = () => copy.evaluate(() => Math.round(document.getElementById('row').scrollLeft));
const tap = async (id) => { await copy.click('#' + id); await copy.waitForTimeout(900); return x(); };
assert.equal(await tap('prev'), 1200, 'back from the start lands on the last item');
assert.equal(await tap('prev'), 900, 'and goes on back from there');
assert.equal(await tap('next'), 1200);
assert.equal(await tap('next'), 0, 'forward from the end lands on the first item');
assert.equal(await tap('next'), 300);
assert.equal(await copy.locator('text=/viewing a snapshot of how this page|interactive replica of a real website/').count(), 0, 'no "links are disabled" note for an arrow press');
await copy.click('#row'); await copy.waitForTimeout(300);
assert.equal(await copy.locator('text=/viewing a snapshot of how this page|interactive replica of a real website/').count(), 1, 'the card itself still shows the note');
assert.equal(copy.url(), home, 'and the copy is not left');
await browser.close(); srv.close();
console.log('scroller loop: ok');
process.exit(0);
