// A sideways row that passes while the page scrolls through a box whose height is the site's own rule (AEO Conf's
// sessions row, a Webflow site, 2026-12-22: a box of 300vh in the stylesheet, the row moved by the site's code so its
// far end arrives as the box ends). Kept as distances measured at the saved window size, the copy's row was 28px out
// at a 1024-wide window and ran past its end or stopped short at every size but the saved one. Capture (scrollLinked)
// keeps it as the sideways rule at that pace with no box height ("bh" 0); ours (HTRACK_SCRIPT) leaves the box to the
// site's rule and follows the row's own width at any window size.
// Usage: node test-htrack-rule-box.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { scrollLinked } from './capture.mjs';
import { HTRACK_SCRIPT } from './build.mjs';

const live = `<!doctype html><style>body{margin:0}.pad{height:900px;background:#eee}
.c{height:300vh}.s{position:sticky;top:0;height:100vh;overflow:hidden;width:90vw;margin:0 auto}.w{display:flex;gap:20px;height:60vh;width:max-content}
.w div{flex:0 0 420px;height:100%;background:#36c}.w div:nth-child(odd){background:#c33}</style>
<div class="pad"></div><div class="c" id="c"><div class="s" id="s"><div class="w" id="w"><div></div><div></div><div></div><div></div><div></div><div></div></div></div></div><div class="pad"></div>
<script>
const c = document.getElementById('c'), s = document.getElementById('s'), w = document.getElementById('w');
function move() { const y = scrollY - c.offsetTop, max = w.scrollWidth - s.clientWidth, room = c.offsetHeight - s.offsetHeight;
  w.style.transform = 'translate3d(' + (-max * Math.max(0, Math.min(1, y / room))) + 'px,0,0)'; }
addEventListener('scroll', move); addEventListener('resize', move); move();
</script>`;

const browser = await chromium.launch({ executablePath: process.env.PRESERVE_CHROMIUM || undefined });
const cap = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await cap.setContent(live); await cap.waitForTimeout(200);
await scrollLinked(cap);
const marks = await cap.evaluate(() => { const w = document.getElementById('w'); return { track: w.getAttribute('data-pv-htrack'), pts: w.getAttribute('data-pv-scroll'), box: document.getElementById('c').getAttribute('style') }; });
assert.deepEqual(JSON.parse(marks.track || 'null'), { p: 1, bh: 0 }, 'kept as a sideways row at its own pace, no box height: ' + marks.track + ' ' + (marks.pts || '').slice(0, 200));
assert.equal(marks.pts, null, 'not as distances');

const saved = await cap.evaluate(() => { document.querySelectorAll('script').forEach((s) => s.remove()); return '<!doctype html>' + document.documentElement.outerHTML; });
const copy = saved.replace('</body>', HTRACK_SCRIPT + '</body>');
const look = (p, y) => p.evaluate(async (y) => { scrollTo(0, y); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  return { x: Math.round(document.getElementById('w').getBoundingClientRect().left), H: document.documentElement.scrollHeight, box: document.getElementById('c').style.height }; }, y);
for (const [vw, vh] of [[1440, 900], [1024, 700], [1728, 1000]]) {
  const ref = await browser.newPage({ viewport: { width: vw, height: vh } }); await ref.setContent(live);
  const p = await browser.newPage({ viewport: { width: vw, height: vh } }); await p.setContent(copy); await p.waitForTimeout(100);
  for (const y of [0, 900, 900 + vh * 0.5, 900 + vh, 900 + vh * 1.7, 900 + vh * 2, 900 + vh * 2.6]) {
    const a = await look(ref, y), b = await look(p, y);
    assert.ok(Math.abs(a.x - b.x) <= 2 && a.H === b.H, `at ${vw}x${vh}, scrolled ${y}: live ${JSON.stringify(a)}, copy ${JSON.stringify(b)}`);
    assert.equal(b.box, '', 'the box keeps the height the site gave it');
  }
  await ref.close(); await p.close();
}

// With the rule off it is kept as distances, as before.
process.env.PRESERVE_OFF = 'trackRuleBox';
const { scrollLinked: again } = await import('./capture.mjs?off');
const off = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await off.setContent(live); await off.waitForTimeout(200); await again(off);
assert.equal(await off.evaluate(() => document.getElementById('w').getAttribute('data-pv-htrack')), null, 'off: not a sideways rule');
await browser.close();
console.log('htrack rule box: ok');
