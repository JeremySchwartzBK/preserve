// The own-styles step compares a photo of the page under the site's stylesheets with one under ours, and leaves out
// parts an endless animation keeps moving (own-css.mjs pctDiff with boxes from lib.mjs ENDLESS_MOTION_RECTS). Jubilee
// Housing, Dec 15: a wall of photos gliding across the first screen sat 2 px further left in one photo than in the
// other, the same on every run, and the copy was held for 1.02% of the page "looking different". Two made-up photos:
// the same but for a striped band shifted 2 px. Compared whole they differ; with the band's box left out they do not,
// and a real difference outside the box still counts. The box is given in page measures taken at half the photo's
// width (a sharper screen), so it is scaled to the photo.
// Usage: node test-own-css-moving-mask.mjs
import assert from 'node:assert/strict';
import { PNG } from 'pngjs';
import { pctDiff } from './own-css.mjs';

const W = 800, H = 600;
const photo = (shift, extra) => {
  const p = new PNG({ width: W, height: H });
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4; let v = 255;
    if (y >= 100 && y < 400 && x >= 100 && x < 700) v = Math.floor((x + shift) / 8) % 2 ? 30 : 220;   // the gliding band
    if (extra && y >= 450 && y < 500 && x >= 100 && x < 300) v = 0;                                     // something really different
    p.data[i] = p.data[i + 1] = p.data[i + 2] = v; p.data[i + 3] = 255;
  }
  return PNG.sync.write(p);
};
const box = [{ x: 50, y: 50, w: 300, h: 150, vw: 400 }];
assert.ok(pctDiff(photo(0), photo(2)) > 5, 'compared whole, the shifted band reads as a difference');
assert.equal(pctDiff(photo(0), photo(2), box), 0, 'with the moving part left out the photos are the same');
const real = pctDiff(photo(0), photo(2, true), box);
assert.ok(real > 1.5 && real < 3, `a difference elsewhere still counts (${real}%)`);
// A part one line of pixels higher (a height that ends in part of a pixel, rounded the other way) is the same part, on
// platforms other than Squarespace; three lines are a move, and a changed part still counts (Little Big Bikes, 2026-12-26).
const lines = (up, extra) => {
  const p = new PNG({ width: W, height: H });
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4; let v = 255;
    if (y + up >= 200 && y + up < 500) v = Math.floor((y + up) / 5) % 2 ? 40 : 210;
    if (extra && y >= 40 && y < 100 && x < 300) v = 0;
    p.data[i] = p.data[i + 1] = p.data[i + 2] = v; p.data[i + 3] = 255;
  }
  return PNG.sync.write(p);
};
assert.ok(pctDiff(lines(0), lines(1)) > 5, 'on Squarespace one line up still reads as a difference, as before');
process.env.PRESERVE_PLATFORM = 'shopify';
assert.ok(pctDiff(lines(0), lines(1)) < 0.5, `elsewhere it does not (${pctDiff(lines(0), lines(1))}%)`);
assert.ok(pctDiff(lines(0), lines(3)) > 5, 'three lines up does');
const both = pctDiff(lines(0), lines(1, true)); assert.ok(both > 3 && both < 4.5, `and so does a changed part (${both}%)`);
console.log('ok: endlessly moving parts are left out of the own-styles comparison');
