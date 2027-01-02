// A slideshow of one slide keeps its row's width and its slide's height at every window size (build.mjs loneSlides):
// Almada Label's big photo stopped at the recorded width, and one recorded out of sight had no height (2026-12-30).
// Usage: node test-lone-slides.mjs   (no browser)
import assert from 'node:assert/strict';
import { load } from 'cheerio';
const { loneSlides } = await import('./build.mjs');
const row = (cfg, slides) => `<div data-pv-swiper='${JSON.stringify(cfg)}'><div class="swiper-wrapper" style="height: 944px; transform: translate3d(0px, 0px, 0px)">${slides}</div></div>`, one = '<div class="swiper-slide" style="width: 1425px; margin-right: 0px">Photo</div>';
const run = (cfg, slides = one) => { const $ = load(row({ effect: 'slide', spv: 1, autoHeight: true, ...cfg }, slides)); const n = loneSlides($); return [n, $('.swiper-slide').first().attr('style'), $('.swiper-wrapper').attr('style')]; };
assert.deepEqual(run({ bp: { base: [1, 0], at: [[1025, 1, 0]] } }), [1, 'width: 100%; margin-right: 0px', 'transform: translate3d(0px, 0px, 0px)']);
assert.match(run({ autoHeight: false })[2], /height: 944px/, 'a height the row was given stays');
assert.equal(run({}, '<style>p{}</style>' + one)[0], 1, 'a style written into the row is no slide');
const same = [0, 'width: 1425px; margin-right: 0px', 'height: 944px; transform: translate3d(0px, 0px, 0px)'];
assert.deepEqual(run({}, one + one), same, 'two slides are the player\'s');
assert.deepEqual(run({ bp: { base: [1, 0], at: [[1025, 3, 0]] } }), same, 'three to a row on wide windows: left alone');
assert.deepEqual(run({ spv: null }), same); assert.deepEqual(run({ vert: 1 }), same);
console.log('lone slides: ok');
