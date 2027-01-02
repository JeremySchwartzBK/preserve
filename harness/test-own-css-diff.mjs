// What a state's rule has to write again beside what changed (own-css.mjs diffDecls), without a browser.
// "border-color" and "border-bottom" overlap and neither holds the other whole: Almada's menu tabs (Shopify, 2027-01-01).
// Usage: node test-own-css-diff.mjs
import assert from 'node:assert/strict';
import { diffDecls, LOOKS_NOW, KEEP_REST_LOOKS, looksFrom } from './own-css.mjs';

const REST = [['border-color', 'currentcolor', false], ['border-bottom', '1px solid transparent', false], ['color', 'gray', false]];
const LIT = [['border-bottom', '1px solid transparent', false], ['border-color', 'black', false], ['color', 'black', false]];
const names = (a, z) => diffDecls(a, z).map((x) => x[0]);
process.env.PRESERVE_PLATFORM = 'shopify';
assert.deepEqual(names(LIT, REST), ['border-color', 'border-bottom', 'color'], 'going back, the side written after it on the site is written again');
assert.deepEqual(names(REST, LIT), ['border-color', 'color'], 'lighting up, the side stands before it and stays out, or it would win');
process.env.PRESERVE_OFF = 'bordersCross';
assert.deepEqual(names(LIT, REST), ['border-color', 'color'], 'the rule off: as before');
delete process.env.PRESERVE_OFF; delete process.env.PRESERVE_PLATFORM;
assert.deepEqual(names(LIT, REST), ['border-color', 'color'], 'Squarespace: as before');
assert.deepEqual(names([['margin', '0', false], ['margin-top', '4px', false]], [['margin', '8px', false], ['margin-top', '4px', false]]), ['margin', 'margin-top'], 'a longhand kept under a changed shorthand');
// One side under its two names: Puntaloca's slideshow (Shopify, 2027-01-01).
const AT = (n) => [['padding-bottom', n, false], ['padding-block-start', '0px', false], ['padding-block-end', '0px', false]];
process.env.PRESERVE_PLATFORM = 'shopify';
assert.deepEqual(names(AT('64px'), AT('80px')), ['padding-bottom', 'padding-block-end'], 'the name written last is written again after it');
assert.deepEqual(names([['padding-block-end', '4px', false], ['padding-bottom', '8px', false]], [['padding-block-end', '4px', false], ['padding-bottom', '9px', false]]), ['padding-bottom'], 'one written before it stays out');
process.env.PRESERVE_OFF = 'logicalTwins';
assert.deepEqual(names(AT('64px'), AT('80px')), ['padding-bottom'], 'the rule off: as before');
delete process.env.PRESERVE_OFF; delete process.env.PRESERVE_PLATFORM;
assert.deepEqual(names(AT('64px'), AT('80px')), ['padding-bottom'], 'Squarespace: as before');
// Only the looks that changed are handed over, and what comes out is the whole reading again (Sonari's readings are ten
// megabytes each, 2027-01-01): a part that changed, one that is gone, one that is new, and the rest the very same lists.
{
  const rest = { 1: { '': [['color', 'red', false]] }, 2: { '': [['top', '0px', true]], '::before': [['content', '"x"', false]] }, 3: {} };
  const now = { 1: { '': [['color', 'red', false]] }, 2: { '': [['top', '4px', true]], '::before': [['content', '"x"', false]] }, 4: { '': [['left', '1px', false]] } };
  const had = globalThis.window; globalThis.window = { __oc: { capture: () => now } };
  assert.deepEqual(looksFrom(rest, LOOKS_NOW()), now); // (nothing kept yet: all of it)
  KEEP_REST_LOOKS(rest); const text = LOOKS_NOW(), got = looksFrom(rest, text);
  globalThis.window = had;
  assert.deepEqual(got, now); assert.equal(got[1], rest[1]); assert.deepEqual(Object.keys(JSON.parse(text).ch), ['2', '4']);
}
console.log('own css diff: ok');
process.exit(0);
