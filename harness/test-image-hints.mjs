// Pictures of a slideshow are drawn together with their slide, not decoded on the side (build.mjs imageHints, rule
// slideDecode): Yellowbox's photo row flashed grey as photos came in (2026-12-29). No browser needed.
// Usage: node test-image-hints.mjs
import assert from 'node:assert/strict';
import { load } from 'cheerio';
const run = async (platform, off = '') => {
  if (platform) process.env.PRESERVE_PLATFORM = platform; else delete process.env.PRESERVE_PLATFORM;
  process.env.PRESERVE_OFF = off;
  const { imageHints } = await import('./build.mjs');
  const $ = load(`<div data-pv-gal='{"auto":3000}'><img id="self" width="9" height="9" loading="lazy" decoding="async"></div>
    <div data-pv-gal='{"auto":0}'><img id="hand" width="9" height="9" decoding="async"></div><div data-pv-swiper='{"autoplay":0}'><img id="row" width="9" height="9" loading="lazy" decoding="async"></div><img id="page" width="9" height="9"><img id="bare">`);
  imageHints($);
  return Object.fromEntries(['self', 'hand', 'row', 'page', 'bare'].map((i) => [i, `${$('#' + i).attr('loading') || '-'} ${$('#' + i).attr('decoding') || '-'}`]));
};
const want = process.argv[2];
if (!want) {
  // Which platform it is is read once, as the module loads: each case is a run of its own.
  const { execFileSync } = await import('node:child_process');
  for (const k of ['shopify', 'shopify-off', 'squarespace']) execFileSync(process.execPath, [process.argv[1], k], { stdio: 'inherit' });
  // The photos of a row moved by hand are fetched once the page has loaded and the row is near (Burnside, 2026-12-30);
  // one a phone-only slide keeps out of sight is not.
  const { ROWS_AHEAD_SCRIPT } = await import('./build.mjs'), vm = await import('node:vm');
  const pic = (seen) => ({ loading: 'lazy', getClientRects: () => (seen ? [1] : []) }), pics = [pic(1), pic(0), pic(1)], row = { querySelectorAll: () => pics }, on = {}, later = []; let see = null, left = 0;
  vm.runInNewContext(ROWS_AHEAD_SCRIPT.replace(/<\/?script>/g, ''), { window: { IntersectionObserver: 1 }, IntersectionObserver: class { constructor(f) { see = f; } observe() {} unobserve() { left++; } }, document: { readyState: 'loading', querySelectorAll: () => [row] }, addEventListener: (n, f) => { on[n] = f; }, setTimeout: (f) => later.push(f) });
  assert.ok(!see, 'nothing before the page has loaded'); on.load(); later.forEach((f) => f());
  see([{ isIntersecting: false, target: row }]); assert.deepEqual(pics.map((x) => x.loading), ['lazy', 'lazy', 'lazy'], 'a row far away waits');
  see([{ isIntersecting: true, target: row }]); assert.deepEqual(pics.map((x) => x.loading), ['eager', 'lazy', 'eager']); assert.equal(left, 1);
  assert.ok(pics.every((x) => !('decoding' in x)), 'how they are decoded is not changed on the way: the picture was then never drawn (Little Amps, 2027-01-01)');
  console.log('image hints: ok');
} else {
  const got = await run(want.startsWith('shopify') ? 'shopify' : '', want.endsWith('-off') ? 'slideDecode' : '');
  const side = want === 'shopify' ? '-' : 'async';
  assert.deepEqual(got, { self: `- ${side}`, hand: `lazy ${side}`, row: `lazy ${side}`, page: 'lazy async', bare: '- async' }, want);
}
