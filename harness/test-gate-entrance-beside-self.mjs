// The entrance check watches only a few lost entrances at a time for moving by themselves on the live page; a looping
// drawing spread over seven cells had four found moving by itself and the other three held as entrances that never
// played (forghetti.com's phone, Webflow clean test, 2026-12-26). A lost cell next to one found moving by itself goes
// with it (gate.mjs besideSelf; PRESERVE_OFF=entranceSelfAll turns the step off). No browser.
// Usage: node test-gate-entrance-beside-self.mjs
import assert from 'node:assert/strict';
const { besideSelf } = await import('./gate.mjs');
const lost = ['in:12:1', 'in:12:2', 'in:13:2', 'in:20:0'];
assert.deepEqual(besideSelf(lost, new Set(['in:11:1'])), ['in:13:2', 'in:20:0'], 'the cells beside one moving by itself go');
assert.deepEqual(besideSelf(lost, new Set(['in:11:1', 'in:14:3'])), ['in:20:0'], 'a chain of them goes');
assert.deepEqual(besideSelf(lost, new Set()), lost, 'none found moving: all stay');
assert.deepEqual(besideSelf(['odd-key', 'in:5:5'], new Set(['in:5:4'])), ['odd-key'], 'a key of another shape stays');
console.log('gate entrance beside self: ok');
