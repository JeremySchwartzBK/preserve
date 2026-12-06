// A section held in place while the page scrolls past it the way GSAP pins one (Strong Sites' picture sequence, gap row
// 122): inside a box that keeps its place (.pin-spacer), "position: fixed" while held, then a transform once the hold
// ends. The capture (capture.mjs scrollLinked) reads where the section sits against that box as the move, so the
// copy's stand-in (build.mjs SCROLL_FX_SCRIPT) holds it the same way instead of letting it scroll off and jump.
// Usage: node test-pin-spacer.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { scrollLinked } from './capture.mjs';
import { SCROLL_FX_SCRIPT } from './build.mjs';

const HOLD = 1600;
const live = `<!doctype html><style>body{margin:0}.pad{height:900px;background:#eee}#sec{height:100vh;background:#c33;box-sizing:border-box}
#sec i{display:block;width:200px;height:60px;background:#fff;margin:40px}</style>
<div class="pad"></div><div class="pin-spacer" id="sp" style="padding-bottom:${HOLD}px;height:calc(100vh + ${HOLD}px);box-sizing:border-box"><section id="sec"><i></i></section></div><div class="pad"></div><div class="pad"></div>
<script>
const sp = document.getElementById('sp'), sec = document.getElementById('sec');
function move() { const s = scrollY - sp.offsetTop;
  if (s < 0) sec.style.cssText = 'transform:translate(0px, 0px)';
  else if (s <= ${HOLD}) sec.style.cssText = 'position:fixed;top:0;left:0;width:' + innerWidth + 'px;transform:translate(0px, 0px)';
  else sec.style.cssText = 'transform:translate(0px, ${HOLD}px)'; }
addEventListener('scroll', move); move();
</script>`;

const browser = await chromium.launch({ executablePath: process.env.PRESERVE_CHROMIUM || undefined });
const cap = await browser.newPage({ viewport: { width: 1200, height: 800 } });
await cap.setContent(live); await cap.waitForTimeout(200);
await scrollLinked(cap);
const mark = await cap.evaluate(() => document.getElementById('sec').getAttribute('data-pv-scroll'));
assert.ok(mark, 'the held section is kept as a scroll effect');

const saved = await cap.evaluate(() => { document.querySelectorAll('script').forEach((s) => s.remove()); document.getElementById('sec').style.cssText = 'transform:translate(0px, 0px)'; return '<!doctype html>' + document.documentElement.outerHTML; });
const copy = saved.replace('</body>', SCROLL_FX_SCRIPT + '</body>');
const top = (p, y) => p.evaluate(async (y) => { scrollTo(0, y); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); return Math.round(document.getElementById('sec').getBoundingClientRect().top); }, y);
const ref = await browser.newPage({ viewport: { width: 1200, height: 800 } }); await ref.setContent(live);
const p = await browser.newPage({ viewport: { width: 1200, height: 800 } }); await p.setContent(copy); await p.waitForTimeout(100);
for (const y of [0, 500, 900, 1000, 1500, 2100, 2500, 2700, 3200]) {
  const a = await top(ref, y), b = await top(p, y);
  assert.ok(Math.abs(a - b) <= 60, `at ${y}: the section sits as live (${a} vs ${b})`);
}
assert.ok(Math.abs(await top(p, 1700)) <= 50, 'held at the top in the middle of the hold');
await browser.close();
console.log('pinned section: all passed');
