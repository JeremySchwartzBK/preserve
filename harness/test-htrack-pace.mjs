// A sideways row moved at its own pace, by its written "left": two panels pass while the page scrolls one window
// height, inside a box the page's code makes two windows tall, and below a set width the section stops sticking and
// the panels simply follow one another (Eddie Rocket's sideways section, a SquareKicker add-on's, 2026-12-15: the
// copy's row never moved, so its second panel could not be reached). Capture (scrollLinked) keeps it as the sideways
// rule at that pace; ours (HTRACK_SCRIPT) follows it at any window size and lets go in a narrow window.
// Usage: node test-htrack-pace.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { scrollLinked } from './capture.mjs';
import { HTRACK_SCRIPT } from './build.mjs';

const live = `<!doctype html><style>body{margin:0}.pad{height:900px;background:#eee}
.c{position:relative}.s{position:sticky;top:0;height:100vh;overflow:hidden}.w{position:absolute;top:0;display:flex;height:100%}
.w section{flex:0 0 100vw;width:100vw;height:100%}.w section:nth-child(odd){background:#c33}.w section:nth-child(even){background:#36c}
@media (max-width:767px){.c{height:auto!important}.s{position:static;height:auto}.w{position:static;display:block}.w section{height:400px}}</style>
<div class="pad"></div><div class="c" id="c"><div class="s" id="s"><div class="w" id="w"><section></section><section></section></div></div></div><div class="pad"></div>
<script>
const c = document.getElementById('c'), w = document.getElementById('w');
function size() { c.style.height = (2 * innerHeight) + 'px'; move(); }
function move() { if (innerWidth < 768) { w.style.left = '0px'; return; } const s = scrollY - c.offsetTop, max = w.scrollWidth - innerWidth, room = c.offsetHeight - innerHeight;
  w.style.left = -Math.round(max * Math.max(0, Math.min(1, s / room))) + 'px'; }
addEventListener('scroll', move); addEventListener('resize', size); size();
</script>`;

const browser = await chromium.launch({ executablePath: process.env.PRESERVE_CHROMIUM || undefined });
const cap = await browser.newPage({ viewport: { width: 1200, height: 800 } });
await cap.setContent(live); await cap.waitForTimeout(200);
await scrollLinked(cap);
const marks = await cap.evaluate(() => { const w = document.getElementById('w'); return { track: w.getAttribute('data-pv-htrack'), pts: w.getAttribute('data-pv-scroll'), left: w.style.left, tmp: document.querySelectorAll('[data-preserve-sll]').length }; });
assert.deepEqual(JSON.parse(marks.track || 'null'), { p: 1, bh: 2 }, 'kept as a sideways row at its own pace, the box two windows tall: ' + marks.track);
assert.deepEqual([marks.pts, marks.left, marks.tmp], [null, '0px', 0], 'not as distances; the row is saved at its start');

const saved = await cap.evaluate(() => { document.querySelectorAll('script').forEach((s) => s.remove()); return '<!doctype html>' + document.documentElement.outerHTML; });
const copy = saved.replace('</body>', HTRACK_SCRIPT + '</body>');
const look = (p, y) => p.evaluate(async (y) => { scrollTo(0, y); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const w = document.getElementById('w'), s = document.getElementById('s'); return { x: Math.round(w.getBoundingClientRect().left), top: Math.round(s.getBoundingClientRect().top), H: document.documentElement.scrollHeight }; }, y);
for (const [vw, vh] of [[1200, 800], [1024, 600], [1600, 1000], [700, 800]]) {
  const ref = await browser.newPage({ viewport: { width: vw, height: vh } }); await ref.setContent(live);
  const p = await browser.newPage({ viewport: { width: vw, height: vh } }); await p.setContent(copy); await p.waitForTimeout(100);
  const a0 = await look(ref, 0), b0 = await look(p, 0);
  assert.equal(b0.H, a0.H, `${vw}x${vh}: the page is as long as live (${a0.H} vs ${b0.H})`);
  for (const y of [0, 700, 900, 1000, 1200, 1500, 1700, 1900, 2400, a0.H]) {
    const a = await look(ref, y), b = await look(p, y);
    assert.ok(Math.abs(a.x - b.x) <= 2 && a.top === b.top, `${vw}x${vh} at ${y}: the row sits as live (${JSON.stringify(a)} vs ${JSON.stringify(b)})`);
  }
  await ref.close(); await p.close();
}
// One window made narrow and wide again: the row lets go, then follows again.
{ const p = await browser.newPage({ viewport: { width: 1200, height: 800 } }); await p.setContent(copy); await p.waitForTimeout(100);
  await p.setViewportSize({ width: 700, height: 800 }); await p.waitForTimeout(150);
  const n = await look(p, 1100); assert.equal(n.x, 0, 'made narrow, the row no longer moves: ' + JSON.stringify(n));
  await p.setViewportSize({ width: 1200, height: 800 }); await p.waitForTimeout(150);
  const b = await look(p, 1300); assert.ok(Math.abs(b.x + 600) <= 2, 'wide again, it follows the scroll again: ' + JSON.stringify(b)); }
await browser.close();
console.log('sideways row at its own pace: all passed');
