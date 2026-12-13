// Which live entrances count as lost in the copy (gate.mjs lostEntrances). The next cell over answers for one; so does
// the same row band with as many of the same kind in the copy, whatever the column (girlfriend.com's press logos fade
// in turn by themselves: the live look caught the one on the right, the copy's look two on the left, 2026-12-13).
// Usage: node test-gate-entrance-match.mjs
import assert from 'node:assert/strict';
import { lostEntrances } from './gate.mjs';

const e = (how) => ({ how });
assert.deepEqual(lostEntrances({ 'in:6:3': e('fades') }, { 'in:5:0': e('fades'), 'in:5:1': e('fades') }), [], 'the same row band, other columns');
assert.deepEqual(lostEntrances({ 'in:6:3': e('fades') }, { 'in:6:2': e('slides') }), [], 'the next cell over');
assert.deepEqual(lostEntrances({ 'in:6:3': e('fades') }, { 'in:5:0': e('slides') }), ['in:6:3'], 'another kind far along the row does not answer for it');
assert.deepEqual(lostEntrances({ 'in:6:0': e('fades'), 'in:6:2': e('fades'), 'in:6:3': e('fades') }, { 'in:6:0': e('fades') }), ['in:6:2', 'in:6:3'], 'three fade in live, one in the copy: the far ones are lost');
assert.deepEqual(lostEntrances({ 'in:9:1': e('slides') }, { 'in:3:1': e('slides') }), ['in:9:1'], 'far down the page is lost');
assert.deepEqual(lostEntrances({ 'in:2:0': e('drawn') }, {}), ['in:2:0']);
console.log('gate entrance match: ok');
process.exit(0);
