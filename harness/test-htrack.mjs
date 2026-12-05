// A row that scrolls sideways as you scroll down (State of Sage's gallery) keeps doing so in the copy: capture
// (capture.mjs scrollLinked) sees a row wider than the sticky section around it, moved left exactly as far as the page
// has scrolled, and keeps that rule (data-pv-htrack); ours (build.mjs HTRACK_SCRIPT) follows it at any window width.
// Also: an effect inside a sticky section is measured from the box around that section, not the moving sticky box.
// Usage: node test-htrack.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { scrollLinked } from './capture.mjs';
import { HTRACK_SCRIPT, SCROLL_FX_SCRIPT } from './build.mjs';

// The live page, made the way the site's script makes it: the box around the sticky section is the row's width less
// the window's, plus the window's height; the row moves with the scroll; a caption inside fades as you go.
const live = `<!doctype html><style>body{margin:0}.pad{height:900px;background:#eee}
.c{position:relative}.s{position:sticky;top:0;height:100vh;overflow:hidden}.w{display:flex;height:100%}
.w section{flex:0 0 100vw;height:100%}.w section:nth-child(odd){background:#c33}.w section:nth-child(even){background:#36c}
#cap{position:absolute;left:20px;top:20px;width:200px;height:40px;background:#fff}</style>
<div class="pad"></div><div class="c" id="c"><div class="s" id="s"><div class="w" id="w"><section></section><section></section><section></section><section></section></div><div id="cap"></div></div></div><div class="pad"></div>
<script>
const c = document.getElementById('c'), w = document.getElementById('w'), cap = document.getElementById('cap');
function size() { c.style.height = (w.scrollWidth - innerWidth + innerHeight) + 'px'; move(); }
function move() { const s = scrollY - c.offsetTop, max = w.scrollWidth - innerWidth, x = Math.max(0, Math.min(max, s));
  w.style.transform = 'translateX(' + -x + 'px)'; cap.style.opacity = String(Math.round(Math.max(0.2, 1 - x / max) * 100) / 100); }
addEventListener('scroll', move); addEventListener('resize', size); size();
</script>`;

const browser = await chromium.launch({ executablePath: process.env.PRESERVE_CHROMIUM || undefined });
const cap = await browser.newPage({ viewport: { width: 1200, height: 800 } });
await cap.setContent(live); await cap.waitForTimeout(200);
await scrollLinked(cap);
const marks = await cap.evaluate(() => ({ track: document.getElementById('w').getAttribute('data-pv-htrack'), wscroll: document.getElementById('w').getAttribute('data-pv-scroll'), cap: document.getElementById('cap').getAttribute('data-pv-scroll') }));
assert.ok(marks.track, 'the row is kept as a sideways track');
assert.equal(marks.wscroll, null, 'not as distances');
assert.ok(marks.cap, 'the fading caption is kept as distances');
assert.ok(Math.abs(JSON.parse(marks.track).o) <= 2, 'the row starts moving as the section reaches the top');

// The copy: no page script; the box height and the row's position as the page was left; plus ours.
const saved = await cap.evaluate(() => { document.querySelectorAll('script').forEach((s) => s.remove()); return '<!doctype html>' + document.documentElement.outerHTML; });
const copy = saved.replace('</body>', HTRACK_SCRIPT + SCROLL_FX_SCRIPT + '</body>');
const look = (p, y) => p.evaluate(async (y) => { scrollTo(0, y); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const w = document.getElementById('w'), s = document.getElementById('s'); return { x: Math.round(w.getBoundingClientRect().left), top: Math.round(s.getBoundingClientRect().top), o: +getComputedStyle(document.getElementById('cap')).opacity, H: document.documentElement.scrollHeight }; }, y);
for (const [vw, vh] of [[1200, 800], [1024, 700], [1600, 900]]) {
  const ref = await browser.newPage({ viewport: { width: vw, height: vh } }); await ref.setContent(live);
  const p = await browser.newPage({ viewport: { width: vw, height: vh } }); await p.setContent(copy); await p.waitForTimeout(100);
  const a0 = await look(ref, 0), b0 = await look(p, 0);
  assert.equal(b0.H, a0.H, `${vw}: the page is as long as live, so the whole row can be scrolled through`);
  for (const y of [0, 700, 900, 1300, 2000, 2900, 3600, 4200, a0.H]) {
    const a = await look(ref, y), b = await look(p, y);
    assert.ok(Math.abs(a.x - b.x) <= 1 && a.top === b.top, `${vw} at ${y}: the row sits as live (${JSON.stringify(a)} vs ${JSON.stringify(b)})`);
    if (vw === 1200) assert.ok(Math.abs(a.o - b.o) < 0.06, `at ${y}: the caption inside the sticky section fades as live (${a.o} vs ${b.o})`);
  }
  await ref.close(); await p.close();
}
await browser.close();
console.log('sideways track: all passed');
