// Starting with just an email and the ready email (src/email-start.js). Run: node test-email-start.mjs
import assert from 'node:assert/strict';
import { linkToken, readLinkToken, readyEmail, readyBatchEmail, siteName, startByEmail, readyLink, sendReadyEmails, refineEmail, sendRefineEmails, pagesEmail, sendPagesEmails, handbackEmail, sendHandbackEmails, ipKey, LINK_DAYS } from './src/email-start.js';

const S = 'test-secret';
const tok = await linkToken(S, 'k7f2qx9m', Date.UTC(2026, 11, 22));
assert.equal(await readLinkToken(S, tok, Date.UTC(2026, 11, 23)), 'k7f2qx9m', 'link: reads back');
assert.equal(await readLinkToken(S, tok, Date.UTC(2026, 11, 22) + (LINK_DAYS + 1) * 864e5), 'expired', 'link: expires');
assert.equal(await readLinkToken('other', tok, Date.UTC(2026, 11, 23)), null, 'link: another secret');
assert.equal(await readLinkToken(S, tok.replace('k7f2qx9m', 'k7f2qx9n'), Date.UTC(2026, 11, 23)), null, 'link: another Preserve');
assert.equal(await readLinkToken(S, 'junk'), null);
assert.notEqual(await ipKey(S, '1.2.3.4'), '1.2.3.4', 'network address never kept as is');

assert.equal(siteName({ title: 'Coulson PC | Accountants', url: 'https://coulson.com/' }), 'Coulson PC');
assert.equal(siteName({ title: '', url: 'https://www.minaab.com/x' }), 'minaab.com');
const m = readyEmail({ title: 'Minaab', url: 'https://minaab.com', person_name: 'Nia Long' }, 'https://app.preserve.studio/?ready=x');
assert.equal(m.subject, 'Your Preserve of Minaab is ready to review');
assert.match(m.text, /^Hi Nia,/);
assert.match(m.html, /Review your Preserve/);
assert.match(readyEmail({ title: '<b>', url: 'https://a.com', person_name: 'a@b.com' }, 'l').html, /&lt;b&gt;/, 'names escaped');
assert.match(readyEmail({ title: 'X', url: 'https://a.com', person_name: 'a@b.com' }, 'l').text, /^Hi,/, 'no name from an address');

// POST /start
const env = { TURNSTILE_SECRET: 't', EMAIL_LINK_SECRET: S, RESEND_API_KEY: 'r', SUPABASE_SECRET_KEY: 'k', SUPABASE_URL: 'https://sb.test' };
const req = (path, body) => new Request(`https://host${path}`, { method: 'POST', headers: { origin: 'https://app.preserve.studio', 'cf-connecting-ip': '9.9.9.9' }, body: JSON.stringify(body) });
const turnstile = (ok) => async () => Response.json({ success: ok });
let asked = null;
const sql = (fail) => async (strings, ...vals) => { asked = { q: strings.join('?'), vals }; if (fail) throw new Error(fail); return [{ s: { token: 'tok1', copy: 'c1' } }]; };
let r = await startByEmail(req('/start', { email: 'a@b.co', url: 'https://site.com/', turnstile: 'x' }), env, { sql: sql(), f: turnstile(true) });
assert.equal(r.status, 200); assert.equal((await r.json()).token, 'tok1');
assert.equal(r.headers.get('access-control-allow-origin'), 'https://app.preserve.studio');
assert.equal(asked.vals[0], 'a@b.co'); assert.notEqual(asked.vals[3], '9.9.9.9');
r = await startByEmail(req('/start', { email: 'a@b.co', url: 'https://site.com/', turnstile: 'x' }), env, { sql: sql(), f: turnstile(false) });
assert.equal(r.status, 403, 'bot check failed');
r = await startByEmail(req('/start', { email: 'a@b.co', url: 'http://localhost/', turnstile: 'x' }), env, { sql: sql(), f: turnstile(true) });
assert.equal(r.status, 400);
r = await startByEmail(req('/start', { email: 'a@b.co', url: 'https://site.com/', turnstile: 'x' }), env, { sql: sql('email-busy'), f: turnstile(true) });
assert.equal((await r.json()).error, 'email-busy');
r = await startByEmail(req('/start', { email: 'a@b.co', url: 'https://site.com/' }), { }, { sql: sql(), f: turnstile(true) });
assert.equal(r.status, 503, 'off until its secrets are set');

// POST /ready-link
const calls = [];
const sb = async (u, o) => { calls.push(u); if (u.endsWith('/admin/users')) return new Response('{"msg":"A user with this email address has already been registered"}', { status: 422 }); return Response.json({ properties: { hashed_token: 'h1' } }); };
const target = (row) => async () => [row];
r = await readyLink(req('/ready-link', { token: await linkToken(S, 'k7f2qx9m') }), env, { sql: target({ email: 'a@b.co', needs_account: true }), f: sb });
assert.deepEqual(await r.json(), { token_hash: 'h1', copy: 'k7f2qx9m' });
assert.ok(calls.some((u) => u.endsWith('/admin/users')), 'account made first for a guest');
r = await readyLink(req('/ready-link', { token: await linkToken(S, 'k7f2qx9m', Date.now() - (LINK_DAYS + 1) * 864e5) }), env, { sql: target({ email: 'a@b.co' }), f: sb });
assert.deepEqual(await r.json(), { expired: true, email: 'a@b.co' });
r = await readyLink(req('/ready-link', { token: 'bad' }), env, { sql: target({}), f: sb });
assert.equal(r.status, 400);

// The minute check: sends, then marks.
const sent = [], marked = [], logged = [];
const outbox = async (strings, ...vals) => { const q = strings.join('?'); if (q.includes('record_email_send')) { logged.push(vals); return []; } if (q.includes('ready_email_outbox')) return [{ copy_id: 'k7f2qx9m', studio_id: 's1', kind: 'ready', email: 'a@b.co', person_name: null, title: 'Minaab', url: 'https://minaab.com', needs_account: false }]; if (q.includes('accept_by')) throw new Error('no such function'); marked.push(vals[0]); return []; };
await sendReadyEmails(env, outbox, async (u, o) => { sent.push({ u, b: JSON.parse(o.body), h: o.headers }); return Response.json({ id: 're_9' }); });
assert.deepEqual(logged.map((v) => [v[1], v[2], v[4]]), [['re_9', 'ready', 'a@b.co']], 'the send is logged with Resend\'s id');
assert.equal(sent.length, 1); assert.equal(sent[0].b.to[0], 'a@b.co'); assert.match(sent[0].b.text, /\?ready=k7f2qx9m\./);
assert.equal(sent[0].h['idempotency-key'], 'ready-k7f2qx9m'); assert.deepEqual(marked, ['k7f2qx9m']);
marked.length = 0;
await sendReadyEmails(env, outbox, async () => new Response('nope', { status: 500 }));
assert.deepEqual(marked, [], 'not marked when the send fails');
// The refinement emails: the round's issues in review's words; a round that stopped says so with no button.
{
  const row = { job_id: 'j-1', copy_id: 'k7f2qx9m', kind: 'ready', round: 1, email: 'a@b.co', person_name: 'Nia Long', title: 'Minaab', url: 'https://minaab.com', fixed: ['Logo too big'], open: ['<b>Menu</b> sticks'] };
  const m = refineEmail(row, 'https://app.preserve.studio/?ready=x');
  assert.equal(m.subject, 'Your refinement of Minaab is ready');
  assert.match(m.text, /^Hi Nia,/); assert.match(m.text, /Appear fixed:\n- Logo too big/); assert.match(m.text, /Do not appear fixed:\n- <b>Menu<\/b> sticks/);
  assert.match(m.html, /&lt;b&gt;Menu/, 'issues escaped'); assert.match(m.html, /1 appear fixed, 1 still open/);
  const none = refineEmail({ ...row, fixed: [], open: [] }, 'l');
  assert.doesNotMatch(none.text, /Appear fixed|not fixed/, 'no lists when the round worked on no pinned issue');
  const failed = refineEmail({ ...row, kind: 'failed' }, 'l');
  assert.equal(failed.subject, 'Your refinement of Minaab didn’t finish');
  assert.match(failed.text, /investigating/); assert.doesNotMatch(failed.html, /Review your Preserve/);
  const got = [], done = [];
  const box = async (strings, ...vals) => { const q = strings.join('?'); if (q.includes('record_email_send')) return []; return q.includes('refine_email_outbox') ? [row] : (done.push(vals[0]), []); };
  await sendRefineEmails(env, box, async (u, o) => { got.push({ b: JSON.parse(o.body), h: o.headers }); return new Response('{}'); });
  assert.equal(got.length, 1); assert.equal(got[0].h['idempotency-key'], 'refine-j-1'); assert.match(got[0].b.text, /\?ready=k7f2qx9m\./);
  assert.deepEqual(done, ['j-1']);
  done.length = 0;
  await sendRefineEmails(env, box, async () => new Response('nope', { status: 500 }));
  assert.deepEqual(done, [], 'refine: not marked when the send fails');
}
// "Your new pages are ready" (schema-pages-later.sql): the pages made, any that couldn't be, the deadline; one per job.
{
  const row = { job_id: 'pj-1', copy_id: 'k7f2qx9m', kind: 'ready', email: 'a@b.co', person_name: 'Nia Long', title: 'Minaab', url: 'https://minaab.com', made: ['About', 'Work'], dropped: [], accept_by: '2027-01-12T20:00:00Z', still_waiting: 0 };
  const m = pagesEmail(row, 'https://app.preserve.studio/?ready=x');
  assert.equal(m.subject, 'Your new pages of Minaab are ready');
  assert.match(m.text, /^Hi Nia,/); assert.match(m.text, /New pages are ready in your Preserve of Minaab:\n- About\n- Work/);
  assert.match(m.text, /You have until January 12 to accept it\./); assert.doesNotMatch(m.text, /couldn’t/);
  const one = pagesEmail({ ...row, made: ['About'], dropped: ['shop/mug'], still_waiting: 2, accept_by: null }, 'l');
  assert.equal(one.subject, 'Your new page of Minaab is ready');
  assert.match(one.text, /We couldn’t preserve this one, so it isn’t in your Preserve and you won’t pay for it:\n- \/shop\/mug/);
  assert.match(one.text, /Two more pages are still being made/); assert.doesNotMatch(one.text, /You have until/);
  const none = pagesEmail({ ...row, kind: 'failed', made: [], dropped: ['about', 'work'] }, 'l');
  assert.equal(none.subject, 'We couldn’t add those pages to your Preserve of Minaab');
  assert.match(none.text, /- \/about\n- \/work/); assert.match(none.text, /Your Preserve is unchanged, and you won’t pay for those pages\./);
  const got = [], done = [];
  const box = async (strings, ...vals) => { const q = strings.join('?'); if (q.includes('record_email_send')) return []; return q.includes('pages_email_outbox') ? [row] : (done.push(vals[0]), []); };
  await sendPagesEmails(env, box, async (u, o) => { got.push({ b: JSON.parse(o.body), h: o.headers }); return new Response('{}'); });
  assert.equal(got.length, 1); assert.equal(got[0].h['idempotency-key'], 'pages-pj-1'); assert.deepEqual(done, ['pj-1']);
  done.length = 0;
  await sendPagesEmails(env, box, async () => new Response('nope', { status: 500 }));
  assert.deepEqual(done, [], 'pages: not marked when the send fails');
  assert.equal(await sendPagesEmails(env, async () => { throw new Error('function pages_email_outbox() does not exist'); }), 0, 'not built yet: nothing sent');
  // A homepage-first Preserve's ready email says its other pages are on their way.
  const r1 = { studio_id: 's9', copy_id: 'hhhh1111', kind: 'ready', email: 'a@b.co', person_name: 'Nia', title: 'Minaab', url: 'https://minaab.com', pages: 4, waiting: 3 };
  const h = readyBatchEmail([r1], { hhhh1111: 'l' }, null);
  assert.match(h.text, /Your other three pages are still being made\. You can start reviewing the homepage now/);
  assert.doesNotMatch(readyBatchEmail([{ ...r1, waiting: 0 }], { hhhh1111: 'l' }, null).text, /still being made/);
}
// Several Preserves made together: one email, ready ones linked, failures and ones still being made named.
{
  const base = { studio_id: 's2', email: 'a@b.co', person_name: 'Nia Long', needs_account: false, pages: 1 };
  const rows = [
    { ...base, copy_id: 'aaaa1111', kind: 'ready', title: 'Minaab', url: 'https://minaab.com' },
    { ...base, copy_id: 'bbbb2222', kind: 'ready', title: 'Loam', url: 'https://loam.co' },
    { ...base, copy_id: 'cccc3333', kind: 'failed', title: '', url: 'https://www.gone.com', error: 'We couldn’t open this page: it didn’t answer.' },
    { ...base, copy_id: 'dddd4444', kind: 'failed', title: 'Oops', url: 'https://oops.com', error: 'capture exit 1' },
    { ...base, copy_id: 'eeee5555', kind: 'making', title: 'Slow', url: 'https://slow.com' },
  ];
  const links = Object.fromEntries(rows.map((r) => [r.copy_id, `https://app.preserve.studio/?ready=${r.copy_id}.x`]));
  const m = readyBatchEmail(rows, links, '2027-01-09T20:00:00Z');
  assert.equal(m.subject, '2 Preserves are ready to review');
  assert.match(m.text, /- Minaab: https:\/\/app\.preserve\.studio\/\?ready=aaaa1111/); assert.match(m.text, /- Loam:/);
  assert.match(m.text, /These didn’t work out:\n- gone\.com: We couldn’t open this page/);
  assert.match(m.text, /- Oops: The problem was on our side/, 'our failures never show the raw error');
  assert.doesNotMatch(m.text, /capture exit/);
  assert.match(m.text, /Slow is still being made/); assert.match(m.text, /until January 9 to accept them/);
  assert.match(m.html, /href="https:\/\/app\.preserve\.studio\/\?ready=bbbb2222/);
  const one = readyBatchEmail([rows[0]], links, null);
  assert.equal(one.subject, 'Your Preserve of Minaab is ready to review'); assert.doesNotMatch(one.text, /until/);
  assert.match(readyBatchEmail([rows[0]], links, '2027-01-09T20:00:00Z').text, /until January 9 to accept it\./);
  const oursOnly = readyBatchEmail([rows[3]], links, null);
  assert.equal(oursOnly.subject, 'We couldn’t finish your Preserve of Oops'); assert.doesNotMatch(oursOnly.html, /Submit it again/);
  const pageOnly = readyBatchEmail([rows[2]], links, null);
  assert.equal(pageOnly.subject, 'We couldn’t make a Preserve of gone.com'); assert.match(pageOnly.text, /Submit it again: https/);
  // Sending: one email for the set, every named Preserve marked with the same time, the still-being-made one not.
  const sent2 = [], marks = [];
  const box = async (strings, ...vals) => { const q = strings.join('?');
    if (q.includes('ready_email_outbox')) return rows; if (q.includes('accept_by')) return [{ d: '2027-01-09T20:00:00Z' }]; if (q.includes('record_email_send')) return [];
    marks.push([q.includes('failed') ? 'failed' : 'ready', vals[0], String(vals[1])]); return []; };
  await sendReadyEmails(env, box, async (u, o) => { sent2.push(JSON.parse(o.body)); return new Response('{}'); });
  assert.equal(sent2.length, 1); assert.equal(sent2[0].subject, '2 Preserves are ready to review');
  assert.deepEqual(marks.map((x) => x[0] + ' ' + x[1]), ['ready aaaa1111', 'ready bbbb2222', 'failed cccc3333', 'failed dddd4444']);
  assert.equal(new Set(marks.map((x) => x[2])).size, 1, 'one send time for all');
}
{
  const row = { handback_id: 'h1', copy_id: 'k7f2qx9m', email: 'a@b.co', person_name: 'Ana Lee', title: '', url: 'https://oak.com/', notes: [{ issue: 'Menu', change: 'It opens again' }], unfixed: 'The map is a still picture.' };
  const m = handbackEmail(row, 'https://app.preserve.studio/?ready=x');
  assert.ok(m.subject === 'Your Preserve of oak.com is ready for another look', 'handback subject: ' + m.subject);
  assert.ok(m.text.includes('- Menu: It opens again') && m.text.includes('The map is a still picture.') && m.text.includes('The Preserve Team'), 'handback body');
  assert.ok(m.text.indexOf('mark it and let us know') > m.text.indexOf('Review your Preserve'), 'handback: note after the button');
  const got = [], marked = [];
  const box = async (q, ...v) => { const t = q.join('?'); if (t.includes('handback_email_outbox')) return [row]; if (t.includes('mark_handback_emailed')) marked.push(v[0]); return []; };
  await sendHandbackEmails(env, box, async (u, o) => { got.push({ b: JSON.parse(o.body), h: o.headers }); return new Response('{}'); });
  assert.ok(got.length === 1 && got[0].h['idempotency-key'] === 'handback-h1' && marked[0] === 'h1', 'handback sent and marked');
  marked.length = 0;
  await sendHandbackEmails(env, box, async () => new Response('nope', { status: 500 }));
  assert.ok(!marked.length, 'handback: not marked when the send fails');
}
console.log('email start: all checks pass');
