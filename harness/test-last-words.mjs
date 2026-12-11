// A step that stops says why in the job record: the error's own message, not the lines after it that only say where in
// our code it was thrown. A capture stopped by a bot check read as a crash (measuring thread, 2026-12-11).
// Usage: node test-last-words.mjs
import assert from 'node:assert/strict';
import { lastWords } from './lib.mjs';
const thrown = 'file:///x/capbuild.mjs:11\nawait capture(url, dir);\n^\n\nError: the site showed our browser a bot check\n    at capture (file:///x/capture.mjs:2800:11)\n    at async file:///x/capbuild.mjs:11:106\n\nNode.js v22.1.0';
assert.equal(lastWords(thrown), 'Error: the site showed our browser a bot check');
assert.equal(lastWords('TypeError: x is not a function\n  detail line\n    at f (a.js:1:1)'), 'TypeError: x is not a function | detail line', 'a line of detail under it comes along');
assert.equal(lastWords('one\ntwo\nthree\nfour'), 'two | three | four', 'with no error thrown, the last lines as before');
console.log('last words: ok');
