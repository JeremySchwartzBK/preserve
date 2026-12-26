// A strip whose length follows the window's width repeats after a share of its own length: Sapporo's row of photos,
// saved 14,976 px long on a desktop, is 12,374 px long in a window 1024 wide, so run by the saved distance it jumped at
// the end of each round there, and after a resize it stood 3,900 px from where the same copy opened at that width
// stands (Webflow held-back set, 2026-12-26). With the strip's length noted at capture (l) the round is scaled by its
// length now, at open and at a resize, keeping the place in the round, held or running.
// Usage: node test-ticker-length.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { TICKER_SCRIPT } from './build.mjs';
// Six photos, each a quarter of the window wide; three such lists side by side; saved 1200 wide, 85% through a round.
const list = (id) => `<div ${id ? `id="${id}"` : ''} class="l" data-pv-tick='{"k":"x","v":-100,"p":1800,"hp":0,"l":1800}' style="flex:none;display:flex;transform:translate3d(-85%,0,0)">${'<i style="flex:none;width:25vw;height:50px;display:block"></i>'.repeat(6)}</div>`;
// The same row with its place saved in px, as a script writes it (85% of the saved round).
const pxPage = (old) => `<body style="margin:0">${old ? '<script>window.__pvTickPhaseOld=1</script>' : ''}<div style="overflow:hidden;display:flex">${[list('a'), list(''), list('')].join('').replace(/translate3d\(-85%,0,0\)/g, 'translate3d(-1530px,0,0)')}</div>${TICKER_SCRIPT}</body>`;
const page = (old) => `<body style="margin:0">${old ? '<script>window.__pvNoTickFit=1</script>' : ''}<div style="overflow:hidden;display:flex">${list('a')}${list('')}${list('')}</div>${TICKER_SCRIPT}</body>`;
const read = (p) => p.evaluate(() => { const e = document.getElementById('a'), a = e.getAnimations()[0], ks = a.effect.getKeyframes().map((k) => +k.transform.match(/-?[\d.]+/)[0]);
  return { len: e.offsetWidth, round: Math.abs(ks[1] - ks[0]), x: Math.round(new DOMMatrix(getComputedStyle(e).transform).m41), state: a.playState }; });
const hold = (p) => p.evaluate(() => { for (const a of document.getAnimations()) { a.pause(); a.currentTime = 0; } });
const b = await launch();
try {
  const open = async (w, old) => { const p = await b.newPage({ viewport: { width: w, height: 600 } }); await p.setContent(page(old)); return p; };
  // Opened in a narrower window than it was saved in: the round is the strip's length there.
  const narrow = await open(800); await hold(narrow); const n = await read(narrow);
  assert.equal(n.len, 1200); assert.ok(Math.abs(n.round - 1200) < 1, 'the round is the strip\'s length in this window: ' + JSON.stringify(n));
  assert.ok(Math.abs(n.x + 1020) < 3, 'held at its start it stands where it was saved, 85% along: ' + JSON.stringify(n));
  // Opened as saved, held, then resized to that width: the same place, still held.
  const wide = await open(1200); await hold(wide); const w0 = await read(wide);
  assert.ok(Math.abs(w0.round - 1800) < 1 && Math.abs(w0.x + 1530) < 3, 'as saved at the saved width: ' + JSON.stringify(w0));
  await wide.setViewportSize({ width: 800, height: 600 }); await wide.waitForTimeout(200); const w1 = await read(wide);
  assert.ok(Math.abs(w1.round - 1200) < 1 && Math.abs(w1.x - n.x) < 3 && w1.state === 'paused', 'resized, it stands where the same page opened at that width stands: ' + JSON.stringify([w1, n]));
  // Running, a resize keeps the place in the round.
  const run = await open(1200); await run.waitForTimeout(1000); const r0 = await read(run);
  await run.setViewportSize({ width: 800, height: 600 }); await run.waitForTimeout(150); const r1 = await read(run);
  assert.ok(r1.state === 'running' && Math.abs(r1.x / 1200 - r0.x / 1800) < 0.03, 'a running strip keeps its place in the round: ' + JSON.stringify([r0, r1]));
  // And held at its start after that resize (the order the width check works in), it stands where a page opened at
  // that width and held stands.
  await hold(run); const r2 = await read(run);
  assert.ok(Math.abs(r2.x - n.x) < 3, 'held at its start after a resize while running: ' + JSON.stringify([r2, n]));
  // A place saved in px: opened narrow it starts at the same share of the round as a page resized to that width.
  const openPx = async (w, old) => { const p = await b.newPage({ viewport: { width: w, height: 600 } }); await p.setContent(pxPage(old)); return p; };
  const pn = await openPx(800); await hold(pn); const q = await read(pn);
  assert.ok(Math.abs(q.round - 1200) < 1 && Math.abs(q.x + 1020) < 3, 'a place saved in px is 85% of the round at this width too: ' + JSON.stringify(q));
  const pw = await openPx(1200); await hold(pw); await pw.setViewportSize({ width: 800, height: 600 }); await pw.waitForTimeout(200); const q1 = await read(pw);
  assert.ok(Math.abs(q1.x - q.x) < 3, 'and equals the same page resized to that width: ' + JSON.stringify([q1, q]));
  const po = await openPx(800, true); await hold(po); const q0 = await read(po);
  assert.ok(Math.abs(q0.x - q.x) > 100, 'the old reading started it elsewhere (the test sees the difference): ' + JSON.stringify(q0));
  // The old way: the saved distance at any width.
  const old = await open(800, true); await hold(old); const o = await read(old);
  assert.ok(Math.abs(o.round - 1800) < 1, 'with the switch the round is the saved distance: ' + JSON.stringify(o));
} finally { await b.close(); }
console.log('ok: a gliding strip\'s round follows its length as the window changes');
