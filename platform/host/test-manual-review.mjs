// A Request Manual Review reaches the team once, with what they need. Run: node test-manual-review.mjs
import assert from 'node:assert/strict';
import { caseFor, logManualReviews, manualReviewOn } from './src/manual-review.js';

const row = { id: 'k7f2qx9m', title: 'Kosa', source_url: 'https://kosa.example/', manual_review_at: '2026-12-03T16:40:00Z', email: 'a@example.com', rounds: 1,
  issues: [{ kind: 'issue', body: 'Slideshow stuck', layout: 'desktop' }, { kind: 'finding', body: 'Gallery arrows don’t move it', layout: 'mobile' }] };
const c = caseFor(row);
assert.equal(c.due_at, '2026-12-06T16:40:00.000Z', '72 hours later');
assert.equal(c.app_link, 'https://app.preserve.studio/#/copy/k7f2qx9m');
assert.match(c.issues, /Their pin: Slideshow stuck \(desktop\)/);
assert.match(c.issues, /Our check: Gallery arrows don’t move it \(phone\)/);
assert.equal(caseFor({ ...row, issues: [] }).issues, '(none listed)');

assert.equal(manualReviewOn({}), false);
// Logged only when Airtable takes it; a failure is left for the next minute.
const marked = [];
const db = Object.assign((strings, ...v) => { marked.push(v[0]); return Promise.resolve([]); }, { unsafe: async () => [row, { ...row, id: 'second00' }] });
let n = 0;
const fetcher = async (url, opt) => { n++; assert.equal(url, 'https://hook'); JSON.parse(opt.body); return n === 1 ? { ok: true } : { ok: false, status: 500, text: async () => 'down' }; };
await logManualReviews({ MANUAL_REVIEW_HOOK: 'https://hook' }, db, fetcher);
assert.deepEqual(marked, ['k7f2qx9m']);
console.log('manual review: all checks pass');
