// "Moves by itself on the live page but stays still" holds a copy only for a part that really stays still
// (gate.mjs heldStill). A drawing that plays the same file at the same pace changed 2.2% of its cell between the two
// pictures of a look on the live page and 1.4% in the copy, which starts it as it comes into view and so catches
// another point of its round; the copy was held although the drawing plays (Advalo, phone, 2026-12-22).
// PRESERVE_OFF=stillMeansStill restores the old reading.
// Usage: node test-gate-held-still.mjs
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
if (process.env.PV_T_CHILD) {
  const { heldStill } = await import('./gate.mjs');
  const at = { blockId: 'x' };
  const live = { a: { moving: true, frac: 0.022, at }, b: { moving: true, frac: 0.3, at }, c: { moving: true, frac: 0.05, at }, d: { moving: false, frac: 0, at }, e: { moving: true, frac: 0.2, at } };
  const copy = { a: { moving: false, frac: 0.014, at }, b: { moving: false, frac: 0, at }, c: { moving: false, frac: 0.004, at }, d: { moving: false, frac: 0, at }, e: { moving: true, frac: 0.02, at } };
  // The edge of something that moves in the copy too (squares of the window, named cell:row:column): a square that
  // barely moves on the live page next to one the copy moves in is not held; one that moves a lot there, one under a
  // film, and one with nothing moving near it in the copy still are.
  const live2 = { 'cell:1:1': { moving: true, frac: 0.089, at }, 'cell:1:2': { moving: true, frac: 0.027, at }, 'cell:1:3': { moving: true, frac: 0.2, at }, 'cell:5:0': { moving: true, frac: 0.03, at }, 'cell:2:2': { moving: true, frac: 0, overVideo: true, at } };
  const copy2 = { 'cell:1:1': { moving: true, frac: 0.03, at }, 'cell:1:2': { moving: false, frac: 0, at }, 'cell:1:3': { moving: false, frac: 0, at }, 'cell:5:0': { moving: false, frac: 0, at }, 'cell:2:2': { moving: false, frac: 0, at } };
  // A square under a film on the live page that the playing film only reaches into in the copy (the film sits a
  // little higher there) is not held; one the copy has no playing film near still is.
  const live3 = { 'cell:2:0': { moving: true, frac: 0.106, overVideo: true, at }, 'cell:3:0': { moving: true, frac: 0.244, byVideo: true, at }, 'cell:4:0': { moving: true, frac: 0.1, overVideo: true, at } };
  const copy3 = { 'cell:2:0': { moving: false, frac: 0.002, byVideo: true, at }, 'cell:3:0': { moving: false, frac: 0.004, byVideo: true, at }, 'cell:4:0': { moving: false, frac: 0, at } };
  // A square barely moving because an add-on's film reaches a few lines into it, next to the square where the copy keeps
  // that add-on as a still picture, is not held; one that moves more, and one with no such square beside it, are.
  const live4 = { 'cell:3:0': { moving: true, frac: 0.024, at }, 'cell:4:0': { moving: true, frac: 0.9, at }, 'cell:4:1': { moving: true, frac: 0.2, at }, 'cell:9:0': { moving: true, frac: 0.024, at } };
  const copy4 = { 'cell:3:0': { moving: false, frac: 0, at }, 'cell:4:0': { moving: false, frac: 0, byStill: true, at }, 'cell:4:1': { moving: false, frac: 0, at }, 'cell:9:0': { moving: false, frac: 0, at } };
  console.log(JSON.stringify([heldStill(live, copy).map(([k]) => k), heldStill(live2, copy2).map(([k]) => k), heldStill(live3, copy3).map(([k]) => k), heldStill(live4, copy4).map(([k]) => k)]));
  process.exit(0);
}
const run = (off, platform) => JSON.parse(execFileSync(process.execPath, [new URL(import.meta.url).pathname], { env: { ...process.env, PV_T_CHILD: '1', PRESERVE_OFF: off, ...(platform ? { PRESERVE_PLATFORM: platform } : {}) }, encoding: 'utf8' }).trim().split('\n').pop());
assert.deepEqual(run('')[0], ['b', 'c'], 'a part that moves less in the copy is not held; one that does not move, or barely flickers, is');
assert.deepEqual(run('stillMeansStill')[0], ['a', 'b', 'c'], 'with the rule off the old reading comes back');
assert.deepEqual(run('')[1], ['cell:1:3', 'cell:5:0', 'cell:2:2'], 'the rim of something the copy moves next door is not held; the rest is');
assert.deepEqual(run('edgeOfMotion')[1], ['cell:1:2', 'cell:1:3', 'cell:5:0', 'cell:2:2'], 'with that rule off it is held as before');
assert.deepEqual(run('')[2], ['cell:4:0'], 'a square the playing film reaches into in the copy is not held; a film gone still is');
assert.deepEqual(run('filmReachesIn')[2], ['cell:2:0', 'cell:3:0', 'cell:4:0'], 'with that rule off it is held as before');
assert.deepEqual(run('', 'shopify')[3], ['cell:4:1', 'cell:9:0'], "the edge of an add-on's film beside its still picture is not held; the rest is");
assert.deepEqual(run('besideStill', 'shopify')[3], ['cell:3:0', 'cell:4:1', 'cell:9:0'], 'with that rule off it is held as before');
assert.deepEqual(run('')[3], ['cell:3:0', 'cell:4:1', 'cell:9:0'], 'nor does it change a Squarespace check');
console.log('ok: only parts that really stay still are held as frozen');
