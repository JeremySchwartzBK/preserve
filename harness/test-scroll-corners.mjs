// The turning points a scroll record misses are added where two straight stretches meet (scroll-corners.mjs).
// No browser. Usage: node test-scroll-corners.mjs
import assert from 'node:assert/strict';
import { scrollCorners } from './scroll-corners.mjs';
const rec = (f, n = 14) => Array.from({ length: n }, (_, j) => { const y = j * 225, [x, o] = f(y); return [y, `matrix(1, 0, 0, 1, ${+x.toFixed(3)}, 0)`, +o.toFixed(4)]; });
// The copy's own reading: straight lines from point to point.
const read = (p, y) => { let i = 0; while (i < p.length - 2 && p[i + 1][0] < y) i++; const k = (y - p[i][0]) / (p[i + 1][0] - p[i][0]), x = (q) => +q[1].split(',')[4], l = (a, b) => a + (b - a) * k; return [l(x(p[i]), x(p[i + 1])), l(p[i][2], p[i + 1][2])]; };
const worst = (p, f) => { let w = [0, 0]; for (let y = 0; y <= 2900; y += 10) { const a = read(p, y), b = f(y); w = [Math.max(w[0], Math.abs(a[0] - b[0])), Math.max(w[1], Math.abs(a[1] - b[1]))]; } return w; };
const c01 = (v) => Math.min(1, Math.max(0, v));
// Slides in and fades up to a point at 1240, then fades out; the slide ends there.
const peak = (y) => [y < 1240 ? -300 * c01((1240 - y) / 900) : 0, y < 1240 ? c01((y - 340) / 900) : c01(1 - (y - 1240) / 900)];
const p0 = rec(peak), p1 = scrollCorners(p0);
assert.ok(worst(p0, peak)[1] > 0.08, 'as recorded the peak is cut off');
assert.ok(worst(p1, peak)[1] < 0.02 && worst(p1, peak)[0] < 4, `with the turning point the copy follows: ${worst(p1, peak)}`);
assert.ok(p1.length > p0.length && p1.every((q, i) => !i || q[0] > p1[i - 1][0]), 'points in order');
// Full strength is held for a while inside one gap: never above 1.
const hold = (y) => [0, y < 1150 ? c01((y - 250) / 900) : y < 1300 ? 1 : c01(1 - (y - 1300) / 900)];
const h1 = scrollCorners(rec(hold)); assert.ok(h1.every((q) => q[2] >= 0 && q[2] <= 1)); assert.ok(worst(h1, hold)[1] < 0.02, `held: ${worst(h1, hold)}`);
// A curve, a plain line and a part that turns are left as they were.
const same = (r, why) => assert.deepEqual(scrollCorners(r), r, why);
same(rec((y) => [120 * Math.sin(y / 700), 0.5 + 0.4 * Math.sin(y / 900)]), 'a curve');
same(rec((y) => [-y * 0.2, 1]), 'a steady drift');
same(Array.from({ length: 10 }, (_, j) => { const a = j < 5 ? j * 0.1 : 0.45; return [j * 225, `matrix(${Math.cos(a)}, ${Math.sin(a)}, ${-Math.sin(a)}, ${Math.cos(a)}, 0, 0)`, 1]; }), 'a turning part');
same([[0, 'none', 1], [225, 'none', 0.4], [450, 'none', 1]], 'too few stops to tell');
console.log('scroll-corners: ok');
