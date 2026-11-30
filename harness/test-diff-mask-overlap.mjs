// Masked areas that overlap are counted once, so what is left to compare is never smaller than it is.
// Usage: node test-diff-mask-overlap.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { diffPct } from './check.mjs';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pvmask-'));
const W = 400, H = 300;
const img = async (f, red) => sharp({ create: { width: W, height: H, channels: 3, background: '#ffffff' } })
  .composite(red ? [{ input: { create: { width: 100, height: 100, channels: 3, background: '#ff0000' } }, left: 300, top: 200 }] : []).png().toFile(path.join(dir, f));
await img('a.png', false); await img('b.png', true);
const box = { x: 0, y: 0, w: 300, h: 200 };
const once = await diffPct(path.join(dir, 'a.png'), path.join(dir, 'b.png'), null, [box]);
const twice = await diffPct(path.join(dir, 'a.png'), path.join(dir, 'b.png'), null, [box, box, { x: 0, y: 0, w: 150, h: 100 }]);
assert.equal(twice.pct, once.pct, 'the same area left out twice counts once');
assert.equal(twice.maskedPct, once.maskedPct);
assert.ok(twice.pct <= 100);
console.log('diff-mask-overlap: ok', once.pct, once.maskedPct);
