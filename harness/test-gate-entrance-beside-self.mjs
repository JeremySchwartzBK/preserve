// The entrance check watches only a few lost entrances at a time for moving by themselves on the live page; a looping
// drawing spread over seven cells had four found moving by itself and the other three held as entrances that never
// played (forghetti.com's phone, Webflow clean test, 2026-12-26). A lost cell next to one found moving by itself goes
// with it (gate.mjs besideSelf; PRESERVE_OFF=entranceSelfAll turns the step off). No browser.
// Usage: node test-gate-entrance-beside-self.mjs
import assert from 'node:assert/strict';
const { besideSelf, notSelfOnBoth } = await import('./gate.mjs');
const lost = ['in:12:1', 'in:12:2', 'in:13:2', 'in:20:0'];
assert.deepEqual(besideSelf(lost, new Set(['in:11:1'])), ['in:13:2', 'in:20:0'], 'the cells beside one moving by itself go');
assert.deepEqual(besideSelf(lost, new Set(['in:11:1', 'in:14:3'])), ['in:20:0'], 'a chain of them goes');
assert.deepEqual(besideSelf(lost, new Set()), lost, 'none found moving: all stay');
assert.deepEqual(besideSelf(['odd-key', 'in:5:5'], new Set(['in:5:4'])), ['odd-key'], 'a key of another shape stays');
// A blank cell is a strip's gap only where the strip runs in the copy too (SoccerMaxx's logos, 2026-12-27).
const at = (k) => 'in:' + k;
assert.deepEqual(notSelfOnBoth(['12:3', '7:3'], at, new Set(['in:12:3', 'in:7:3']), new Set(['in:12:3'])), ['7:3'], 'a strip that stands still in the copy is still reported');
console.log('gate entrance beside self: ok');
