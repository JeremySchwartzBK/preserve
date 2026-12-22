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
  console.log(JSON.stringify(heldStill(live, copy).map(([k]) => k)));
  process.exit(0);
}
const run = (off) => JSON.parse(execFileSync(process.execPath, [new URL(import.meta.url).pathname], { env: { ...process.env, PV_T_CHILD: '1', PRESERVE_OFF: off }, encoding: 'utf8' }).trim().split('\n').pop());
assert.deepEqual(run(''), ['b', 'c'], 'a part that moves less in the copy is not held; one that does not move, or barely flickers, is');
assert.deepEqual(run('stillMeansStill'), ['a', 'b', 'c'], 'with the rule off the old reading comes back');
console.log('ok: only parts that really stay still are held as frozen');
