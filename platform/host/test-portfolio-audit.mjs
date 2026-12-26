// The Portfolio Audit's form endpoint (src/portfolio-audit.js). Run: node test-portfolio-audit.mjs
import assert from 'node:assert/strict';
import { requestAudit, CONSENT } from './src/portfolio-audit.js';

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
console.log('portfolio audit endpoint: all checks pass');
