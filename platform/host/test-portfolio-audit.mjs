// The Portfolio Audit's form endpoint (src/portfolio-audit.js). Run: node test-portfolio-audit.mjs
import assert from 'node:assert/strict';
import { requestAudit, CONSENT, auditEmail, sendAuditEmails, sendAuditReviews, auditReview, reviewToken } from './src/portfolio-audit.js';

const env = { TURNSTILE_SECRET: 't', EMAIL_LINK_SECRET: 's' };
const req = (body, origin = 'https://preserve.studio') => new Request('https://host/audit', { method: 'POST', headers: { origin, 'cf-connecting-ip': '9.9.9.9' }, body: JSON.stringify(body) });
const turnstile = (ok) => async () => Response.json({ success: ok });
let asked = null;
const sql = (fail) => async (strings, ...vals) => { asked = vals; if (fail) throw new Error(fail); return [{ a: { state: 'queued' } }]; };

let r = await requestAudit(req({ email: 'd@studio.co', portfolio: 'www.studio.co/work', turnstile: 'x', from: '/audit?from=li' }), env, { sql: sql(), f: turnstile(true) });
assert.equal(r.status, 200); assert.equal((await r.json()).state, 'queued');
assert.equal(r.headers.get('access-control-allow-origin'), 'https://preserve.studio');
assert.equal(asked[1], 'https://www.studio.co/work', 'address made whole');
assert.notEqual(asked[2], '9.9.9.9', 'network address never kept as is');
assert.equal(JSON.parse(JSON.stringify(asked[3])).consent, CONSENT, 'consent wording kept');
r = await requestAudit(req({ email: 'd@studio.co', portfolio: 'https://studio.co/', turnstile: 'x' }), env, { sql: sql(), f: turnstile(false) });
assert.equal(r.status, 403, 'bot check');
r = await requestAudit(req({ email: 'd@studio.co', portfolio: 'http://localhost/', turnstile: 'x' }), env, { sql: sql(), f: turnstile(true) });
assert.equal(r.status, 400);
r = await requestAudit(req({ email: 'd@studio.co', portfolio: 'https://studio.co/', turnstile: 'x' }), env, { sql: sql('email-limit'), f: turnstile(true) });
assert.equal(r.status, 422); assert.equal((await r.json()).error, 'email-limit');
asked = null;
r = await requestAudit(req({ email: 'd@studio.co', portfolio: 'https://studio.co/', company: 'Acme' }), env, { sql: sql(), f: turnstile(true) });
assert.equal(r.status, 200); assert.equal(asked, null, 'hidden field filled: nothing saved');
r = await requestAudit(req({ email: 'd@studio.co', portfolio: 'https://studio.co/', turnstile: 'x' }, 'https://evil.com'), env, { sql: sql(), f: turnstile(true) });
assert.equal(r.headers.get('access-control-allow-origin'), null, 'other sites not allowed');
r = await requestAudit(req({ email: 'd@studio.co', portfolio: 'https://studio.co/' }), {}, { sql: sql(), f: turnstile(true) });
assert.equal(r.status, 503, 'off until its secrets are set');

// The results email.
let m = auditEmail({ secret: 'abc', portfolio: 'https://www.dee.studio/work', counts: { intact: 1, small_changes: 3, redesigned: 1, unclear: 2 }, other_platform: 0 });
assert.equal(m.subject, 'Your portfolio audit: four of five live sites still look like the screenshots of your work');
assert.match(m.text, /We compared the seven live client sites in your portfolio \(dee\.studio\) with the screenshots of your work\./);
assert.match(m.text, /One has already been redesigned, so the version in your case study no longer exists anywhere live\./);
assert.match(m.text, /The four that still match can become Preserves/);
assert.match(m.text, /on the waitlist, and we’ll email you as soon as it opens/); assert.doesNotMatch(m.text, /\$/, 'no price');
assert.match(m.text, /See your report: https:\/\/preserve\.studio\/report\/abc/);
assert.match(m.html, /asked for a portfolio audit/);
m = auditEmail({ secret: 'x', portfolio: 'a.co', counts: { redesigned: 2, gone: 1, intact: 1 }, other_platform: 1 }, { beta: false });
assert.match(m.text, /Two have already been redesigned and one is gone, so the versions in your case studies no longer exist/);
assert.match(m.text, /The one that still matches can become a Preserve/);
assert.match(m.text, /Webflow and Shopify are next/); assert.doesNotMatch(m.text, /private beta/);
assert.equal(auditEmail({ secret: 'x', portfolio: 'a.co', counts: { unclear: 3 } }).subject, 'Your portfolio audit is ready');
// Sending: marked only after Resend says yes; one key per report.
const sent = [], marked = [];
const dbq = async (strings, ...vals) => (strings.join('?').includes('outbox') ? [{ id: 'r1', email: 'd@studio.co', secret: 's', portfolio: 'a.co', counts: { intact: 1 } }] : (marked.push(vals[0]), []));
await sendAuditEmails({ RESEND_API_KEY: 'k' }, dbq, async (url, o) => { sent.push(o.headers['idempotency-key']); return new Response('{}', { status: 200 }); });
assert.deepEqual(sent, ['audit-r1']); assert.deepEqual(marked, ['r1']);
marked.length = 0;
await sendAuditEmails({ RESEND_API_KEY: 'k' }, dbq, async () => new Response('no', { status: 500 }));
assert.deepEqual(marked, [], 'not marked when the send fails');

// With the audit's Preserve: it leads, the report link follows.
m = auditEmail({ secret: 'abc', portfolio: 'dee.studio', counts: { intact: 3 }, preserve_copy: 'k1', preserve_title: 'Bloom Bakery | Home', preserve_url: 'https://bloom.com/' }, { preserveLink: 'https://app/?ready=t' });
assert.match(m.text, /already made a Preserve of Bloom Bakery for you/);
assert.match(m.text, /The other two that still match can become Preserves too/);
assert.match(m.text, /Accept this one and you’re in/);
assert.match(m.text, /Review your Preserve: https:\/\/app\/\?ready=t/);
assert.match(m.text, /See your full report: https:\/\/preserve\.studio\/report\/abc/);
m = auditEmail({ secret: 'abc', portfolio: 'dee.studio', counts: { intact: 1 }, preserve_copy: 'k1', preserve_url: 'https://bloom.com/' }, { preserveLink: 'x' });
assert.doesNotMatch(m.text, /can become/, 'the only match is the Preserve');

// Jeremy's review: an email with a signed link; the page; a choice only by POST.
const renv = { RESEND_API_KEY: 'k', EMAIL_LINK_SECRET: 'sec' };
const id = '11111111-2222-3333-4444-555555555555';
let mail = null, reviewed = [];
const rdb = async (strings, ...vals) => {
  const q = strings.join('?');
  if (q.includes('audit_review_outbox')) return [{ id, portfolio: 'https://dee.studio/', email: 'd@studio.co', counts: { intact: 2, redesigned: 1 }, preserve_copy: 'k1', preserve_status: 'review', preserve_held: false, preserve_title: 'Bloom', preserve_url: 'https://bloom.com/' }];
  if (q.includes('audit_for_review')) return [{ a: { id, state: 'review', email: 'd@studio.co', portfolio: 'https://dee.studio/', counts: { intact: 2 }, files: id, secret: 'abc', preserveSite: 0, cost: 0.4,
    projects: [{ client: 'Bloom', category: 'intact', reason: 'Same.', liveUrl: 'https://bloom.com/', caseUrl: 'https://dee.studio/bloom', platform: 'Squarespace', launch: { file: 'launch-0.jpg' }, live: 'live-0.jpg' }],
    preserve: { id: 'k1', status: 'review', held: false, title: 'Bloom', url: 'https://bloom.com/' } } }];
  if (q.includes('review_portfolio_audit')) { reviewed.push(vals); return [{ state: 'ready' }]; }
  return [];
};
await sendAuditReviews(renv, rdb, async (url, o) => { mail = JSON.parse(o.body); return new Response('{}'); });
assert.deepEqual(mail.to, ['jeremy@preserve.studio']); assert.match(mail.subject, /dee\.studio/);
const tok = await reviewToken('sec', id);
assert.ok(mail.text.includes(`/audit-review/${id}/${tok}`), 'signed link in the email');
assert.match(mail.text, /ready to accept by our checks/);
const at = (path, init) => new Request('https://host' + path, init);
r = await auditReview(at(`/audit-review/${id}/${'0'.repeat(40)}`), renv, { sql: rdb });
assert.equal(r.status, 404, 'a wrong signature opens nothing');
r = await auditReview(at(`/audit-review/${id}/${tok}`), renv, { sql: rdb });
let page = await r.text();
assert.match(page, /Approve and send/); assert.match(page, /Send without the Preserve/); assert.match(page, /already made a Preserve of Bloom/);
assert.match(page, /view\.preserve\.studio\/c\/k1\/\?review/); assert.deepEqual(reviewed, [], 'looking changes nothing');
const fd = new FormData(); fd.set('outcome', 'approved');
r = await auditReview(at(`/audit-review/${id}/${tok}`, { method: 'POST', body: fd }), renv, { sql: rdb });
assert.match(await r.text(), /Sending within a minute/); assert.deepEqual(reviewed, [[id, 'approved']]);
console.log('portfolio audit endpoint, emails and review: all checks pass');
