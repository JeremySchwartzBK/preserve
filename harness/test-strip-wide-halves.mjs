// An endless ticker made of two halves, each wider than the window (a logo row: two 2,700 px halves in a 1,200 px
// window). The player sent a half round to the far end while its tail was still on screen, so the left of the row
// stood blank for seconds of every turn (2026-12-22). Every moment of a full turn now has the window covered.
// Usage: node test-strip-wide-halves.mjs
import assert from 'node:assert/strict';
import { GALLERY_SCRIPT } from './build.mjs';
import { launch } from './lib.mjs';

const slides = [0, 1].map((j) => `<li data-pv-gi="${j}" style="flex:none;width:2700px;height:120px;background:hsl(${j * 120},70%,50%)">${j}</li>`).join('');
// A fast drift so a whole turn (5,400 px) passes in the test's few seconds.
const cfg = { id: 0, auto: 0, w: 1200, strip: { sl: [0, 1], gap: 0, al: 's', x0: 0, pw: 1200, by: 1, inf: true, cur: [0], max: 0, drift: 1500, vh: 120 }, steps: [[['', '', '', 0], ['', '', '', 0]]] };
const html = `<!doctype html><html><head><style>ul{margin:0;padding:0;list-style:none;display:flex}</style></head><body style="margin:0">
<div style="width:1200px;overflow:hidden"><div data-pv-gal='${JSON.stringify(cfg)}'><ul>${slides}</ul></div></div>${GALLERY_SCRIPT}</body></html>`;
const browser = await launch();
try {
  const p = await browser.newPage({ viewport: { width: 1200, height: 400 } });
  const errors = []; p.on('pageerror', (e) => errors.push(String(e)));
  await p.setContent(html); await p.waitForTimeout(400);
  // Every frame for five seconds: how much of the window no half covers, and how far the row has come.
  const r = await p.evaluate(() => new Promise((done) => {
    let worst = 0, frames = 0, seen = new Set(); const t0 = performance.now();
    (function look(now) {
      const rs = [...document.querySelectorAll('[data-pv-gi]')].map((e) => e.getBoundingClientRect()).filter((r) => r.right > 0 && r.left < 1200).sort((a, b) => a.left - b.left);
      let at = 0; for (const r of rs) { if (r.left > at + 1) break; at = Math.max(at, r.right); }
      worst = Math.max(worst, 1200 - Math.min(1200, at)); frames++; seen.add(document.elementFromPoint(5, 60).getAttribute('data-pv-gi'));
      if (now - t0 < 5000) requestAnimationFrame(look); else done({ worst: Math.round(worst), frames, seen: [...seen].sort() });
    })(t0);
  }));
  assert.deepEqual(errors, [], 'the player runs without errors');
  assert.ok(r.frames > 30, `the row was watched while it ran (${r.frames} frames)`);
  assert.deepEqual(r.seen, ['0', '1'], 'both halves pass the left edge, so a whole turn was watched');
  assert.equal(r.worst, 0, `the window is covered at every moment (widest blank ${r.worst} px)`);
  console.log('strip wide halves: ok');
} finally { await browser.close(); }
process.exit(0);
