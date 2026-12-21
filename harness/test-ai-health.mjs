// The runtime AI not answering (ai-health.mjs) is told apart from it working and from a day when nothing called it.
// Made-up records in the shape the runner stores (verdict.info.vetted, verdict.info.autoFix, tour_draft).
// Usage: node test-ai-health.mjs
import assert from 'node:assert/strict';
import { health, uses } from './ai-health.mjs';

const LIMIT = '400 {"type":"error","error":{"type":"invalid_request_error","message":"You have reached your specified API usage limits."},"request_id":"req_1"}';
const good = (at) => ({ at, vetted: { looked: 3, errors: 0 }, autoFix: { tried: 2, attempts: [{ kept: true, usd: 0.4, summary: 'Made the gallery play.' }, { kept: false, usd: 0.3, summary: 'Could not make the strip drag.' }] } });
const bad = (at) => ({ at, vetted: { looked: 0, errors: 4 }, autoFix: { tried: 1, attempts: [{ kept: false, usd: 0, summary: LIMIT }] } });

assert.equal(health([], []).state, 'idle', 'nothing called the AI: nothing to judge by');
assert.equal(health([{ at: '2026-01-01T10:00:00Z', vetted: { looked: 0, errors: 0 } }], []).state, 'idle', 'a copy with no findings to check called nothing');

let r = health([good('2026-01-01T10:00:00Z'), good('2026-01-01T11:00:00Z')], []);
assert.equal(r.state, 'ok'); assert.equal(r.lastWorked, '2026-01-01T11:00:00Z');
assert.equal(uses([good('2026-01-01T10:00:00Z')])[1].failed, 0, 'a fix that was tried and not kept is the AI working');

r = health([good('2026-01-01T10:00:00Z'), bad('2026-01-01T12:00:00Z'), bad('2026-01-01T13:00:00Z')], []);
assert.equal(r.state, 'down', 'the latest work got no answer');
assert.equal(r.failedSince, '2026-01-01T12:00:00Z', 'since the first of the unanswered run');
assert.equal(r.lastWorked, '2026-01-01T10:00:00Z');
assert.match(r.error, /usage limits/, 'with what the API said');
assert.doesNotMatch(r.error, /request_id/, 'without the request number');

r = health([bad('2026-01-01T09:00:00Z'), good('2026-01-01T10:00:00Z')], []);
assert.equal(r.state, 'ok', 'answering again after a bad spell is ok'); assert.match(r.text, /2 earlier one/);

r = health([good('2026-01-01T10:00:00Z')], [{ at: '2026-01-01T11:00:00Z', state: 'failed', error: LIMIT }]);
assert.equal(r.state, 'down', 'a Tour draft refused by the API counts'); assert.equal(r.failedSince, '2026-01-01T11:00:00Z');
r = health([good('2026-01-01T10:00:00Z')], [{ at: '2026-01-01T11:00:00Z', state: 'failed', error: 'The page has no sections to write about.' }]);
assert.equal(r.state, 'ok', 'a draft that failed for its own reasons does not');
r = health([bad('2026-01-01T10:00:00Z')], [{ at: '2026-01-01T11:00:00Z', state: 'done', error: null }]);
assert.equal(r.state, 'ok', 'a finished draft is the AI answering');
// One refused call among answered ones is not an outage.
r = health([{ at: '2026-01-01T10:00:00Z', autoFix: { attempts: [{ kept: false, usd: 0, summary: '529 {"type":"error","error":{"type":"overloaded_error"}}' }, { kept: true, usd: 0.2, summary: 'Fixed.' }] } }], []);
assert.equal(r.state, 'ok');
console.log('ai health: ok');
