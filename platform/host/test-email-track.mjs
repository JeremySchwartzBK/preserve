// Email numbers (src/email-track.js): Resend's signed reports, the unsubscribe link and page, tracked sends.
import assert from 'node:assert/strict';
import { verifyWebhook, resendWebhook, unsubToken, readUnsubToken, unsubscribe, sendTracked } from './src/email-track.js';

const secretRaw = 'test-secret-bytes-123456';
const secret = 'whsec_' + btoa(secretRaw);
const sign = async (id, ts, body) => {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secretRaw), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${id}.${ts}.${body}`)))));
};
const hook = async (body, { ts = Math.floor(Date.now() / 1000), bad = false } = {}) => {
  const b = JSON.stringify(body);
  return new Request('https://h/resend-webhook', { method: 'POST', body: b, headers: { 'svix-id': 'msg_1', 'svix-timestamp': String(ts), 'svix-signature': `v1,${bad ? 'AAAA' : await sign('msg_1', ts, b)}` } });
};
const env = { RESEND_WEBHOOK_SECRET: secret, EMAIL_LINK_SECRET: 'link-secret', RESEND_API_KEY: 'k' };
const calls = [];
const sql = async (strings, ...vals) => { calls.push([strings.join('?'), vals]); return [{ ok: !vals.includes('gone@x.co'), e: 'a@b.co' }]; };

let r = await resendWebhook(await hook({ type: 'email.clicked', data: { email_id: 're_1', created_at: '2026-12-24T10:00:00Z', click: { link: 'https://view.preserve.studio/c/x' } } }), env, { sql });
assert.equal(r.status, 204);
assert.deepEqual(calls.at(-1)[1], ['msg_1', 're_1', 'clicked', '2026-12-24T10:00:00Z', 'https://view.preserve.studio/c/x'], 'a click is stored');
calls.length = 0;
r = await resendWebhook(await hook({ type: 'email.opened', data: { email_id: 're_1' } }, { bad: true }), env, { sql });
assert.equal(r.status, 401, 'a bad signature is turned away'); assert.equal(calls.length, 0);
r = await resendWebhook(await hook({ type: 'email.opened', data: { email_id: 're_1' } }, { ts: Math.floor(Date.now() / 1000) - 900 }), env, { sql });
assert.equal(r.status, 401, 'an old report is turned away');
r = await resendWebhook(await hook({ type: 'contact.created', data: {} }), env, { sql });
assert.equal(r.status, 204); assert.equal(calls.length, 0, 'events we don\'t count are ignored');

const t = await unsubToken('link-secret', 'abcd1234-aaaa');
assert.equal(await readUnsubToken('link-secret', t), 'abcd1234-aaaa');
assert.equal(await readUnsubToken('link-secret', t.slice(0, -1) + (t.at(-1) === '0' ? '1' : '0')), null, 'a changed token fails');
r = await unsubscribe(new Request(`https://h/unsubscribe?t=${t}`), env, { sql });
assert.match(await r.text(), /<form method="post">/, 'GET shows a button, unsubscribes no one');
assert.equal(calls.length, 0);
r = await unsubscribe(new Request(`https://h/unsubscribe?t=${t}`, { method: 'POST', body: 'List-Unsubscribe=One-Click' }), env, { sql });
assert.match(await r.text(), /unsubscribed/); assert.deepEqual(calls.at(-1)[1], ['abcd1234-aaaa', 'one-click']);

calls.length = 0;
const sent = [];
const f = async (u, o) => { sent.push(JSON.parse(o.body)); return Response.json({ id: 're_7' }); };
assert.deepEqual(await sendTracked(env, sql, { kind: 'outreach', tactic: 'congrats', to: 'gone@x.co', subject: 's', text: 't' }, f), { skipped: 'unsubscribed' });
assert.equal(sent.length, 0);
const out = await sendTracked(env, sql, { kind: 'outreach', tactic: 'congrats', to: 'new@x.co', subject: 's', text: 'Hi.\n\nUnsubscribe: {{unsubscribe}}' }, f);
assert.deepEqual(out, { sent: true, id: 're_7' });
assert.match(sent[0].text, /Unsubscribe: https:\/\/.+\/unsubscribe\?t=[A-Za-z0-9-]+\.[0-9a-f]{32}$/);
assert.equal(sent[0].headers['List-Unsubscribe-Post'], 'List-Unsubscribe=One-Click');
assert.match(sent[0].headers['List-Unsubscribe'], /^<https:\/\/.+\/unsubscribe\?t=/);
assert.ok(calls.some(([q, v]) => q.includes('record_email_send') && v[1] === 're_7' && v[2] === 'outreach'), 'the send is logged');
console.log('email numbers: all checks pass');
