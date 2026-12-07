// Part C (autofix.mjs): the first copy fixes only confident findings, within its limits; fixed ones leave the verdict and
// are recorded, failed ones stay with what was tried. A scripted fixer stands in for the model.
// Usage: node test-autofix.mjs
import assert from 'node:assert/strict';
import { autoFix, pickSpots, usdOf, CONFIDENT } from './autofix.mjs';
import { oneItemPerIssue } from '../platform/finding-items.mjs';

const verdict = () => ({
  result: 'fail', notes: [],
  reasons: [
    { code: 'broken-images', spots: [{ blockId: 'b1', layout: 'desktop' }, { blockId: 'b1', layout: 'mobile' }] },
    { code: 'dropdown-broken', spots: [{ blockId: 'b2', layout: 'desktop' }] },
    { code: 'drag-lost', spots: [{ blockId: 'b3', layout: 'desktop', vet: { verdict: 'unsure' } }] },
    { code: 'page-differs', spots: [{ blockId: 'b4', layout: 'desktop' }] },
    { code: 'gallery-does-not-autoplay', spots: [{ blockId: null, layout: 'desktop' }] },
  ],
});
const tokens = { in: 20000, out: 4000, cacheRead: 100000, cacheWrite: 10000 };
const keeps = new Set(['b1']);
const calls = [];
const fixer = async ([pin], opts) => {
  calls.push({ pin, deadline: opts.deadline });
  return [keeps.has(pin.block_id)
    ? { ...pin, fix: { edits: [], adds: [{ file: 'desktop.html', css: 'x{}' }], summary: 'fixed' }, fixed: { kept: true, matches: true, summary: 'pictures pointed at saved files', tokens, turns: 6, ms: 1000 } }
    : { ...pin, fixed: { kept: false, matches: false, summary: 'menu script never ran', why: 'no change was made', tokens, turns: 4, ms: 900 } }];
};

// Which spots: confident kinds only, one per issue, none judged doubtful, none without a block.
assert.deepEqual(pickSpots(verdict()).map(([r, s]) => r.code + ':' + s.blockId), ['broken-images:b1', 'dropdown-broken:b2']);
assert.ok(!CONFIDENT.has('page-differs'), 'a kind people often dismiss is never fixed automatically');

// Off by default: nothing runs.
delete process.env.PRESERVE_AUTOFIX;
{ const v = await autoFix(verdict(), { liveUrl: 'x', copyDir: 'x', dir: '/tmp/x', fixer }); assert.equal(calls.length, 0); assert.equal(v.info, undefined); }

// On: the fixed one leaves the verdict, the other stays with what was tried, and every attempt is recorded.
const v = await autoFix(verdict(), { liveUrl: 'x', copyDir: 'x', dir: '/tmp/x', fixer, force: true });
assert.equal(calls.length, 2);
assert.ok(!v.reasons.some((r) => r.code === 'broken-images'), 'the fixed finding is gone from what the person sees');
const dd = v.reasons.find((r) => r.code === 'dropdown-broken');
assert.equal(dd.spots[0].autoTry.summary, 'menu script never ran', 'what was tried rides on the finding');
assert.equal(v.info.autoFix.fixed, 1); assert.equal(v.info.autoFix.notFixed, 1);
assert.deepEqual(v.info.autoFix.clearedKinds, ['broken-images']);
assert.equal(v.info.autoFix.attempts.length, 2);
assert.ok(v.info.autoFix.usd > 0 && Math.abs(v.info.autoFix.usd - 2 * usdOf(tokens)) < 0.002, 'the cost is recorded');
assert.ok(v.reasons.some((r) => r.code === 'page-differs'), 'other findings are left alone');
assert.equal(v.result, 'fail');

// The cost limit stops further attempts; the time limit is passed on as a deadline.
calls.length = 0;
{ const v2 = await autoFix(verdict(), { liveUrl: 'x', copyDir: 'x', dir: '/tmp/x', fixer, force: true, limits: { findings: 5, ms: 60e3, usd: 0.01 } });
  assert.equal(calls.length, 1); assert.equal(v2.info.autoFix.skipped, 1);
  assert.ok(calls[0].deadline <= Date.now() + 60e3); }

// Everything fixed: the copy no longer fails on them.
keeps.add('b2');
{ const v3 = await autoFix({ result: 'fail', notes: [], reasons: verdict().reasons.slice(0, 2) }, { liveUrl: 'x', copyDir: 'x', dir: '/tmp/x', fixer, force: true });
  assert.equal(v3.reasons.length, 0); assert.equal(v3.result, 'pass'); }

// The tried fix stays with the one review item made from both layouts.
{ const items = oneItemPerIssue([{ blockId: 'b2', layout: 'desktop', code: 'dropdown-broken' }, { blockId: 'b2', layout: 'mobile', code: 'dropdown-broken', autoTry: { summary: 's' } }]);
  assert.equal(items.length, 1); assert.equal(items[0].autoTry.summary, 's'); }

console.log('autofix: ok');
process.exit(0);
