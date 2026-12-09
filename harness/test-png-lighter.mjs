// A heavy PNG picture is saved as WebP when no one could tell, and kept as it is otherwise (gap row 153: other sites
// send their original PNGs; Lantern's copy carried 7.1 MB of them for 2.6 MB converted). Usage: node test-png-lighter.mjs
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { lighterPng } from './png-lighter.mjs';

const W = 1200, H = 800;
// A photo-like picture: soft grain over colour, saved as PNG (heavy).
const grain = () => sharp({ create: { width: W, height: H, channels: 3, noise: { type: 'gaussian', mean: 128, sigma: 40 } } }).blur(1.2).toColourspace('srgb');
const photoPng = await grain().png().toBuffer();
const a = await lighterPng(photoPng);
assert.ok(a && a.length < photoPng.length * 0.7, `the heavy photo is saved smaller (${photoPng.length} -> ${a && a.length})`);
const am = await sharp(a).metadata();
assert.deepEqual([am.format, am.width, am.height], ['webp', W, H], 'as WebP at its own size');

// Transparency kept: the same with a clear border.
const mask = Buffer.alloc(W * H); for (let y = 40; y < H - 40; y++) mask.fill(255, y * W + 40, y * W + W - 40);
const clearPng = await sharp(await grain().raw().toBuffer(), { raw: { width: W, height: H, channels: 3 } }).joinChannel(mask, { raw: { width: W, height: H, channels: 1 } }).png().toBuffer();
const b = await lighterPng(clearPng);
assert.ok(b && b.length < clearPng.length * 0.7, `a heavy picture with a clear border is saved smaller too (${clearPng.length} -> ${b && b.length})`);
const back = await sharp(b).ensureAlpha().raw().toBuffer();
assert.equal(back[3], 0, 'its corner stays clear');
assert.equal(back[((H / 2) * W + W / 2) * 4 + 3], 255, 'its middle stays solid');

// Left alone: a small one, and one that WebP can't make much smaller (flat colour already compresses well).
const small = await sharp({ create: { width: 200, height: 200, channels: 3, background: '#123456' } }).png().toBuffer();
assert.equal(await lighterPng(small), null, 'a small PNG stays');
assert.equal(await lighterPng(Buffer.from('not a picture at all'.repeat(1e4))), null, 'a file that is not a PNG stays');
console.log('png lighter: ok');
