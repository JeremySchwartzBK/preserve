// The confirming look of the motion check goes over only the screens where the first look found something (gate.mjs
// secondLook, PRESERVE_OFF=secondLookScreens). screensOf turns the places found into those screens: each place's row with
// the rows above and below it, in screens of three rows. No browser. Usage: node test-check-screens-of.mjs
import assert from 'node:assert/strict';
const { screensOf } = await import('./check.mjs');
assert.deepEqual(screensOf([]), [], 'nothing found, no screen');
assert.deepEqual(screensOf(['cell:0:1']), [0], 'the first row is on the first screen');
assert.deepEqual(screensOf(['in:4:2']), [1], 'rows 3 to 5 are the second screen');
assert.deepEqual(screensOf(['in:3:0']), [0, 1], 'a row at the top of a screen takes the screen above too (the next cell over counts)');
assert.deepEqual(screensOf(['cell:5:3', 'in:30:1', 'cell:5:0']), [1, 2, 9, 10], 'several places, each screen once, in order');
assert.deepEqual(screensOf(['__shown', 'el:body']), [], 'names that are not places are passed over');
assert.deepEqual(screensOf(['in:7:1'], 4), [1, 2], 'rows per screen can be given');
console.log('check screens of: ok');
