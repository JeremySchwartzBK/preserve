// The gallery probe's picture compare: a faint repaint is not a step, a real step is (Marine Federal, 2026-12-03).
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { galleryMoved } from './check.mjs';

const W = 600, H = 200;
const png = (draw) => { const d = Buffer.alloc(W * H * 4); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const [r, g, b] = draw(x, y); const i = (y * W + x) * 4; d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = 255; } return sharp(d, { raw: { width: W, height: H, channels: 4 } }).png().toBuffer(); };
const tiles = (shift, faint) => png((x, y) => { const t = Math.floor((x + shift) / 150) % 3; const base = [[200, 40, 40], [40, 160, 200], [230, 200, 60]][t]; return x > 400 && faint ? base.map((v) => Math.min(255, v + faint)) : base; });

const a = await tiles(0, 0);
assert.equal(galleryMoved(a, a), false, 'the same picture has not moved');
assert.equal(galleryMoved(a, await tiles(0, 20)), false, 'a faint repaint over a third of it is not a step');
assert.equal(galleryMoved(a, await tiles(150, 0)), true, 'tiles moved one place along is a step');
assert.equal(galleryMoved(a, await tiles(30, 0)), true, 'a part-way slide is a step');
assert.equal(galleryMoved(a, null), true, 'an unknown picture falls back to: different');
console.log('ok galleryMoved');
