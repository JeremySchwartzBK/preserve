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
    <div data-pv-gal='{"auto":0}'><img id="hand" width="9" height="9" decoding="async"></div><img id="page" width="9" height="9"><img id="bare">`);
  imageHints($);
  return Object.fromEntries(['self', 'hand', 'page', 'bare'].map((i) => [i, `${$('#' + i).attr('loading') || '-'} ${$('#' + i).attr('decoding') || '-'}`]));
};
const want = process.argv[2];
if (!want) {
  // Which platform it is is read once, as the module loads: each case is a run of its own.
  const { execFileSync } = await import('node:child_process');
  for (const k of ['shopify', 'shopify-off', 'squarespace']) execFileSync(process.execPath, [process.argv[1], k], { stdio: 'inherit' });
  console.log('image hints: ok');
} else {
  const got = await run(want.startsWith('shopify') ? 'shopify' : '', want.endsWith('-off') ? 'slideDecode' : '');
  const side = want === 'shopify' ? '-' : 'async';
  assert.deepEqual(got, { self: `- ${side}`, hand: `lazy ${side}`, page: 'lazy async', bare: '- async' }, want);
}
