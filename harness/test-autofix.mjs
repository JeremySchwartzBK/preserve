// Part C (autofix.mjs): the first copy tries every finding about the look, page-wide ones too, within its limits; fixed ones leave the verdict and
// are recorded, failed ones stay with what was tried. A scripted fixer stands in for the model.
// Usage: node test-autofix.mjs
import assert from 'node:assert/strict';
import { autoFix, pickSpots, usdOf, SELF_KINDS } from './autofix.mjs';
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
  calls.push({ pin, deadline: opts.deadline, maxUsd: opts.maxUsd });
  return [keeps.has(pin.block_id)
    ? { ...pin, fix: { edits: [], adds: [{ file: 'desktop.html', css: 'x{}' }], summary: 'fixed' }, fixed: { kept: true, matches: true, summary: 'pictures pointed at saved files', tokens, turns: 6, ms: 1000 } }
    : { ...pin, fixed: { kept: false, matches: false, summary: 'menu script never ran', why: 'no change was made', tokens, turns: 4, ms: 900 } }];
};

// What gets a try: every finding about the look, one per issue, confident kinds first, then others on a block, then
// page-wide ones. A doubtful one is tried too; a false alarm, a quiet one and a kind a fix to the look cannot answer are not.
const key = ([r, s]) => r.code + ':' + (s ? s.blockId : 'page');
assert.deepEqual(pickSpots(verdict()).map(key), ['broken-images:b1', 'dropdown-broken:b2', 'drag-lost:b3', 'page-differs:b4', 'gallery-does-not-autoplay:page']);
{ const v = { reasons: [
    { code: 'differs-at-other-widths', detail: 'mobile at 360px: 14.2% of the page differs' },
    { code: 'squarespace-styles-left', detail: 'desktop.html: --tweak-x' },
    { code: 'part-size-differs', spots: [{ blockId: 'p1', layout: 'desktop', vet: { verdict: 'false-alarm' } }] },
    { code: 'part-moved', quiet: true, spots: [{ blockId: 'p2', layout: 'desktop' }] },
    { code: 'broken-images', spots: [{ blockId: 'p3', layout: 'mobile' }] } ] };
  assert.deepEqual(pickSpots(v).map(key), ['broken-images:p3', 'differs-at-other-widths:page']);
  assert.ok(!SELF_KINDS.has('own-stylesheet-mismatch') && !SELF_KINDS.has('breaks-on-resize'), 'our own pipeline kinds are tried on that one Preserve (Dec 16)');
  assert.ok(SELF_KINDS.has('squarespace-styles-left'), 'leftovers in the files are still not for this step');
  assert.deepEqual(pickSpots({ reasons: [{ code: 'own-stylesheet-mismatch', detail: 'desktop 1.02% at 1920' }, { code: 'breaks-on-resize', detail: 'mobile at 360px' }] }).map(key), ['own-stylesheet-mismatch:page', 'breaks-on-resize:page']);
  assert.equal(pickSpots(verdict(), 2).length, 2, 'the limit on findings holds');
  // A page-wide try: the pin has no block, takes the layout the finding names, and a kept fix clears the finding.
  const got = []; const wideFixer = async ([pin]) => { got.push(pin); return [{ ...pin, fix: { edits: [], adds: [{ file: 'mobile.html', css: 'x{}' }], summary: 'w' }, fixed: { kept: pin.code !== 'broken-images', matches: true, summary: 'narrow window fits again', tokens: {}, turns: 3, ms: 500 } }]; };
  const w = await autoFix({ result: 'fail', notes: [], reasons: v.reasons }, { liveUrl: 'x', copyDir: 'x', dir: '/tmp/x', fixer: wideFixer, force: true });
  assert.deepEqual(got.map((p) => [p.block_id, p.layout]), [['p3', 'mobile'], [null, 'mobile']]);
  assert.match(got[1].body, /360px/);
  assert.deepEqual(w.info.autoFix.clearedKinds, ['differs-at-other-widths']);
  assert.ok(!w.reasons.some((r) => r.code === 'differs-at-other-widths') && w.reasons.some((r) => r.code === 'squarespace-styles-left'));
  assert.equal(w.result, 'fail'); }

// Off by default: nothing runs.
delete process.env.PRESERVE_AUTOFIX;
{ const v = await autoFix(verdict(), { liveUrl: 'x', copyDir: 'x', dir: '/tmp/x', fixer }); assert.equal(calls.length, 0); assert.equal(v.info, undefined); }

// On: the fixed one leaves the verdict, the other stays with what was tried, and every attempt is recorded.
const v = await autoFix(verdict(), { liveUrl: 'x', copyDir: 'x', dir: '/tmp/x', fixer, force: true });
assert.equal(calls.length, 5);
assert.ok(!v.reasons.some((r) => r.code === 'broken-images'), 'the fixed finding is gone from what the person sees');
const dd = v.reasons.find((r) => r.code === 'dropdown-broken');
assert.equal(dd.spots[0].autoTry.summary, 'menu script never ran', 'what was tried rides on the finding');
assert.equal(v.info.autoFix.fixed, 1); assert.equal(v.info.autoFix.notFixed, 4);
assert.deepEqual(v.info.autoFix.clearedKinds, ['broken-images']);
assert.equal(v.info.autoFix.attempts.length, 5);
assert.ok(v.info.autoFix.usd > 0 && Math.abs(v.info.autoFix.usd - 5 * usdOf(tokens)) < 0.002, 'the cost is recorded');
assert.equal(v.reasons.find((r) => r.code === 'page-differs').spots[0].autoTry.summary, 'menu script never ran', 'a try that is not kept leaves the finding');
assert.equal(v.reasons.find((r) => r.code === 'gallery-does-not-autoplay').autoTry.summary, 'menu script never ran', 'a page-wide try rides on the finding');
assert.equal(v.result, 'fail');

// The cost limit stops further attempts; the time limit is passed on as a deadline.
calls.length = 0;
{ const v2 = await autoFix(verdict(), { liveUrl: 'x', copyDir: 'x', dir: '/tmp/x', fixer, force: true, limits: { findings: 5, ms: 60e3, usd: 0.01 } });
  assert.equal(calls.length, 1); assert.equal(v2.info.autoFix.skipped, 4);
  assert.ok(calls[0].deadline <= Date.now() + 60e3); }
// Each try is handed what is left of the cost limit, so it stops inside the limit and not only at the next try
// (one try took a copy to $2.11 against $1.50, 2026-12-18).
calls.length = 0;
{ const one = usdOf(tokens);
  await autoFix(verdict(), { liveUrl: 'x', copyDir: 'x', dir: '/tmp/x', fixer, force: true, limits: { findings: 5, ms: 60e3, usd: one * 2.5 } });
  assert.equal(calls.length, 3, 'tries go on while anything is left');
  assert.deepEqual(calls.map((c) => +(c.maxUsd / one).toFixed(2)), [2.5, 1.5, 0.5], 'each try gets what is left');
  process.env.PRESERVE_OFF = 'autoFixTryUsd'; calls.length = 0;
  await autoFix(verdict(), { liveUrl: 'x', copyDir: 'x', dir: '/tmp/x', fixer, force: true, limits: { findings: 5, ms: 60e3, usd: one * 2.5 } });
  delete process.env.PRESERVE_OFF;
  assert.ok(calls.every((c) => c.maxUsd === undefined), 'switched off, a try is given no limit of its own'); }

// Everything fixed: the copy no longer fails on them.
keeps.add('b2');
// A refinement: a block the person pinned had its own fix step and gets no try here; the rest do.
{ const all = pickSpots(verdict()), b = all.find(([, sp]) => sp?.blockId)[1].blockId, rest = pickSpots(verdict(), 10, [b, null]);
  assert.ok(all.some(([, sp]) => sp?.blockId === b) && !rest.some(([, sp]) => sp?.blockId === b), 'the pinned block is left out');
  assert.equal(rest.length, all.filter(([, sp]) => sp?.blockId !== b).length, 'everything else still gets its try'); }
{ const v3 = await autoFix({ result: 'fail', notes: [], reasons: verdict().reasons.slice(0, 2) }, { liveUrl: 'x', copyDir: 'x', dir: '/tmp/x', fixer, force: true });
  assert.equal(v3.reasons.length, 0); assert.equal(v3.result, 'pass'); }

// The tried fix stays with the one review item made from both layouts.
{ const items = oneItemPerIssue([{ blockId: 'b2', layout: 'desktop', code: 'dropdown-broken' }, { blockId: 'b2', layout: 'mobile', code: 'dropdown-broken', autoTry: { summary: 's' } }]);
  assert.equal(items.length, 1); assert.equal(items[0].autoTry.summary, 's'); }

console.log('autofix: ok');
process.exit(0);
