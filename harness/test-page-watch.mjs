// A page that stops answering for good ends its capture, which is begun once more; a busy page, or one that answers
// with errors, does not. No browser. Usage: node test-page-watch.mjs
import assert from 'node:assert/strict';
import { watchPage, onceMoreIfStuck, STUCK_EXIT } from './page-watch.mjs';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const run = async (evaluate) => { let n = 0; const end = watchPage({ evaluate }, () => { n++; }, { everyMs: 10, limitMs: 120 }); await wait(400); end(); return n; };
assert.equal(await run(() => new Promise(() => {})), 1, 'silent for good: told once');
assert.equal(await run(() => wait(60)), 0, 'busy, but it answers');
assert.equal(await run(() => { throw new Error('Execution context was destroyed'); }), 0, 'an error is an answer');
let left = 1; assert.equal(await run(() => (left-- > 0 ? wait(90) : Promise.resolve(1))), 0, 'slow once');
const stuck = () => Promise.reject(new Error(`capbuild.mjs exited ${STUCK_EXIT}: the desktop page stopped answering for 240s`));
let runs = 0; assert.equal(await onceMoreIfStuck(() => (runs++ ? Promise.resolve('copy') : stuck())), 'copy'); assert.equal(runs, 2);
runs = 0; await assert.rejects(onceMoreIfStuck(() => { runs++; return stuck(); }), /stopped answering/); assert.equal(runs, 2, 'once more, not for ever');
runs = 0; await assert.rejects(onceMoreIfStuck(() => { runs++; return Promise.reject(new Error('capbuild.mjs exited 1: x')); })); assert.equal(runs, 1, 'any other end stays the end');
console.log('page watch: ok');
