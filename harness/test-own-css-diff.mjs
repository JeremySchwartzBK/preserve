// What a state's rule has to write again beside what changed (own-css.mjs diffDecls), without a browser.
// "border-color" and "border-bottom" overlap and neither holds the other whole: Almada's menu tabs (Shopify, 2027-01-01).
// Usage: node test-own-css-diff.mjs
import assert from 'node:assert/strict';
import { diffDecls } from './own-css.mjs';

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
console.log('own css diff: ok');
process.exit(0);
