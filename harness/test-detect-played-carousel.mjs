// A carousel library from a code CDN is no "custom animations are shown frozen" note when the copy plays every one of
// the page's carousels with its own player (Beachapalooza's gliding photo strip, 2026-12-15). It still is one when a
// started carousel on the page was not recorded, or when the capture recorded none.
// Usage: node test-detect-played-carousel.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { detect } from './gate.mjs';

const lib = '<script src="https://cdn.jsdelivr.net/npm/swiper@11/swiper-bundle.min.js"></script>';
const car = (mark) => `<div class="strip swiper swiper-initialized swiper-horizontal"${mark ? ` data-pv-swiper='{"n":2}'` : ''}><div class="swiper-wrapper"><div class="swiper-slide">A</div><div class="swiper-slide">B</div></div></div>`;
const note = (body) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-detect-')); fs.writeFileSync(path.join(d, 'rendered-desktop.html'), `<!doctype html><html><head></head><body>${body}</body></html>`); const r = detect(d, {}); fs.rmSync(d, { recursive: true }); return r[5]; };
assert.equal(note(car(true) + car(true) + lib), undefined, 'every carousel is played by the copy');
assert.match(note(car(true) + car(false) + lib) || '', /swiper/, 'one carousel was not recorded');
assert.match(note(car(false) + lib) || '', /swiper/, 'none was recorded');
assert.match(note(car(true) + lib + '<script src="https://cdn.jsdelivr.net/npm/typed.js@2"></script>') || '', /typed/, 'another library still counts');
console.log('detect-played-carousel: ok');
process.exit(0);
