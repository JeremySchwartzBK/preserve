// A capture stopped at its time limit says how far it had got (capture-progress.mjs). Made-up step lists.
// Usage: node test-capture-progress.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { captureProgress } from './capture-progress.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'capprog-'));
assert.equal(captureProgress(dir), 'no part of the capture had finished', 'no file yet');
fs.writeFileSync(path.join(dir, 'capture-steps.json'), '{"scrollReveals:desktop":67,"galleries:desktop":89,"scrollSpy:desktop":183,"intros:desktop":190');
assert.equal(captureProgress(dir), 'no part of the capture had finished', 'a file cut off part way is not read as progress');
fs.writeFileSync(path.join(dir, 'capture-steps.json'), JSON.stringify({ 'scrollReveals:desktop': 67, 'galleries:desktop': 89, 'scrollSpy:desktop': 183, 'intros:desktop': 190.4 }));
assert.equal(captureProgress(dir), '4 parts of the capture had finished, the last "intros:desktop" at 190s; the slowest was "scrollSpy:desktop", 94s');
fs.writeFileSync(path.join(dir, 'capture-steps.json'), JSON.stringify({ 'a:desktop': 5, 'b:desktop': 9 }));
assert.equal(captureProgress(dir), '2 parts of the capture had finished, the last "b:desktop" at 9s', 'no slowest part named when none took long');
fs.rmSync(dir, { recursive: true, force: true });
console.log('capture progress: ok');
