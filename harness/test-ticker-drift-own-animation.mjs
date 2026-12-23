// A strip the player drifts is not also carried along by the site's own endless stylesheet animation. saasholic.com's
// logo strip is moved by a stylesheet animation on its box; on a phone it was recorded as a drifting strip, the
// animation stayed in the copy, and the two together sent the strip by at twice the speed with holes in it
// (first never-seen Webflow round, 2026-12-22). The player stops such an animation on the strip's own boxes; an
// endless animation that does not move anything (a colour pulse) is left alone.
// Usage: node test-ticker-drift-own-animation.mjs
import assert from 'node:assert/strict';
import { GALLERY_SCRIPT } from './build.mjs';
import { launch } from './lib.mjs';

const slides = Array.from({ length: 8 }, (_, j) => `<li data-pv-gi="${j}" style="flex:none;width:185px;height:100px;margin-right:15px;background:#${j % 2 ? 'c33' : '33c'}"></li>`).join('');
const cfg = { id: 0, auto: 0, w: 800, strip: { sl: [0, 1, 2, 3, 4, 5, 6, 7], gap: 15, al: 's', x0: 0, pw: 1600, by: 1, inf: true, cur: [0], max: 0, drift: 40, vh: 100 }, steps: [Array.from({ length: 8 }, () => ['', '', '', 0])] };
const page = (anim) => `<!doctype html><html><head><style>@keyframes scroll{from{transform:translateX(0)}to{transform:translateX(-100%)}}@keyframes pulse{from{background-color:#fff}to{background-color:#eee}}
.box{display:flex;animation:${anim}}ul{margin:0;padding:0;list-style:none;display:flex}</style></head><body style="margin:0"><div style="width:800px;overflow:hidden">
<div class="box" data-pv-gal='${JSON.stringify(cfg)}'><ul>${slides}</ul></div></div>${GALLERY_SCRIPT}</body></html>`;
const browser = await launch();
try {
  const speed = async (anim) => {
    const p = await browser.newPage({ viewport: { width: 1000, height: 600 } });
    const errors = []; p.on('pageerror', (e) => errors.push(String(e)));
    await p.setContent(page(anim)); await p.waitForTimeout(600);
    // Where the strip is: its leftmost slide still in play (slides out of view are parked far away).
    const x = () => p.evaluate(() => { const xs = [...document.querySelectorAll('[data-pv-gi]')].map((e) => e.getBoundingClientRect().left).filter((v) => v > -3000); return [performance.now(), Math.min(...xs)]; });
    const a = await x(); await p.waitForTimeout(1000); const b = await x();
    const own = await p.evaluate(() => getComputedStyle(document.querySelector('.box')).animationName);
    assert.deepEqual(errors, [], 'the player runs without errors');
    await p.close();
    // One slide can come round in that second, so the move is read modulo a slide and its gap.
    let d = b[1] - a[1]; while (d > 100) d -= 200; while (d < -100) d += 200;
    return { v: d / ((b[0] - a[0]) / 1000), own };
  };
  const moved = await speed('scroll 20s linear infinite');
  assert.equal(moved.own, 'none', 'the site\'s own endless animation on the strip is stopped');
  assert.ok(Math.abs(moved.v + 40) < 10, `the strip drifts at the recorded speed, 40 a second, not that plus the animation's 80 (${moved.v.toFixed(1)})`);
  const pulse = await speed('pulse 2s linear infinite');
  assert.equal(pulse.own, 'pulse', 'an endless animation that moves nothing is left alone');
  assert.ok(Math.abs(pulse.v + 40) < 10, `and the strip drifts as recorded (${pulse.v.toFixed(1)})`);
  console.log('ticker drift, own animation: ok');
} finally { await browser.close(); }
process.exit(0);
