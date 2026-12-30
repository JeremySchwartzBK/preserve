// The places between two recorded stops where a scroll effect turns are found, so they can be read (scroll-corners.mjs).
// No browser. Usage: node test-scroll-corners.mjs
import assert from 'node:assert/strict';
import { turningStops, gatherStops } from './scroll-corners.mjs';
const ys = Array.from({ length: 14 }, (_, j) => j * 225), c01 = (v) => Math.min(1, Math.max(0, v)), opt = { ends: [null, [0, 1]], small: [0.5, 0.01] };
const read = (ys, f, y) => { let i = 0; while (i < ys.length - 2 && ys[i + 1] < y) i++; const a = f(ys[i]), b = f(ys[i + 1]), k = (y - ys[i]) / (ys[i + 1] - ys[i]); return a.map((v, c) => v + (b[c] - v) * k); };
const worst = (ys, f) => { const w = [0, 0]; for (let y = 0; y <= 2900; y += 5) read(ys, f, y).forEach((v, c) => { w[c] = Math.max(w[c], Math.abs(v - f(y)[c])); }); return w; };
const more = (f) => [...ys, ...turningStops(ys, ys.map(f), opt)].sort((a, b) => a - b);
// The numbers of the drawing it was seen on: in over 450 px of scroll, two stops long, full at one point, out again.
const peak = (y) => [-850 * c01((1225 - y) / 450), y < 1225 ? c01((y - 775) / 450) : c01(1 - (y - 1225) / 450)];
assert.ok(worst(ys, peak)[1] > 0.15 && worst(ys, peak)[0] > 100, 'as recorded, the peak and the end of the slide are cut off');
assert.ok(worst(more(peak), peak)[1] < 0.02 && worst(more(peak), peak)[0] < 6, `read at the turning places too, it is followed: ${worst(more(peak), peak)}`);
const hold = (y) => [0, y < 1150 ? c01((y - 700) / 450) : y < 1300 ? 1 : c01(1 - (y - 1300) / 450)];
assert.ok(worst(more(hold), hold)[1] < 0.02, `held at full strength inside one gap: ${worst(more(hold), hold)}`);
assert.deepEqual(turningStops(ys, ys.map((y) => [-y * 0.2, 1]), opt), [], 'a steady drift has nowhere to look');
assert.deepEqual(turningStops(ys, ys.map(() => [0, 1]), opt), [], 'nor has a part that stays as it is');
assert.deepEqual(turningStops([0, 225], [[0, 1], null], opt), [], 'a look that could not be read is passed over');
assert.deepEqual(gatherStops([[100, 500], [103], [104, 900]], { max: 2 }), [103, 500], 'places close together are one, the most asked for first');
console.log('scroll-corners: ok');
