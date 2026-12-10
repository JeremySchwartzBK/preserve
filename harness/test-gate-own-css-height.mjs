// Our stylesheet step is held for a page height that changed by more than the one pixel rounding gives.
// Usage: node test-gate-own-css-height.mjs
import assert from 'node:assert/strict';
import { ownCssHeightOff } from './gate.mjs';
assert.equal(ownCssHeightOff([4283, 4282]), false, 'one pixel is rounding');
assert.equal(ownCssHeightOff([4282, 4283]), false);
assert.equal(ownCssHeightOff([4283, 4283]), false);
assert.equal(ownCssHeightOff([4283, 4281]), true, 'two pixels is a change');
assert.equal(ownCssHeightOff(undefined), false);
console.log('gate own css height: ok');
process.exit(0);
