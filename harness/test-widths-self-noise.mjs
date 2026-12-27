// The allowance at another width takes in how far the live page had moved from the capture at the layout's own width
// (resize.mjs widthNoise): Mercury showed its capture one hero and every later visit another, and its copy was held
// for 52% of the first screen at 1024 (custom-built sites, held-back set, 2026-12-25). PRESERVE_OFF=widthsSelfNoise
// Usage: node test-widths-self-noise.mjs
import assert from 'node:assert/strict';
const { widthNoise } = await import('./resize.mjs');
const r = { width: 1024, firstScreen: { pct: 52 }, liveNoise: { firstScreen: { pct: 0 }, fullPage: { pct: 0.4 } } };
const self = { firstScreen: { pct: 43.3 }, fullPage: { pct: 3.6 } };
assert.deepEqual(widthNoise(r, self), { firstScreen: 43.3, fullPage: 3.6 }, 'the live page moved from the capture: that counts');
assert.deepEqual(widthNoise(r, null), { firstScreen: 0, fullPage: 0.4 }, 'with no second visit, only the noise at that width');
assert.deepEqual(widthNoise({ liveNoise: { firstScreen: { pct: 50 } } }, self), { firstScreen: 50, fullPage: 3.6 }, 'the larger of the two');
process.env.PRESERVE_OFF = 'widthsSelfNoise';
assert.deepEqual(widthNoise(r, self), { firstScreen: 0, fullPage: 0.4 }, 'switched off: as before');
console.log('widths self noise: ok');
