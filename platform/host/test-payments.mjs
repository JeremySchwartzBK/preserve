// Paying for Preserves through Stripe (src/payments.js). Run: node test-payments.mjs
import assert from 'node:assert/strict';
import { form, sessionFields, signatureOk, checkout, stripeNotice, unaccept } from './src/payments.js';

// Form fields the way Stripe reads them.
assert.equal(form({ a: 1, b: { c: 'x', d: { 0: { e: 2 } } }, z: undefined }).toString(), 'a=1&b%5Bc%5D=x&b%5Bd%5D%5B0%5D%5Be%5D=2');

const o = { purchase: 'p1', studio: 's1', copy: 'k7f2qx9m', customer: null, email: 'a@b.co', currency: 'usd',
  lines: [{ name: 'Preserve: Minaab', cents: 2500, qty: 1 }, { name: 'Extra page', cents: 500, qty: 2 }] };
let s = sessionFields(o, {});
assert.equal(s.success_url, 'https://app.preserve.studio/?paid=p1#/copy/k7f2qx9m');
assert.equal(s.cancel_url, 'https://app.preserve.studio/?unpaid=p1#/copy/k7f2qx9m');
assert.equal(s.line_items[1].quantity, 2); assert.equal(s.line_items[1].price_data.unit_amount, 500);
assert.equal(s.customer_email, 'a@b.co'); assert.equal(s.customer_creation, 'always'); assert.equal(s.automatic_tax, undefined);
s = sessionFields({ ...o, copy: null, customer: 'cus_1' }, { STRIPE_TAX: 'on' });
assert.equal(s.customer, 'cus_1'); assert.equal(s.customer_email, undefined); assert.equal(s.automatic_tax.enabled, true);
assert.equal(s.success_url, 'https://app.preserve.studio/?paid=p1#/');

// Stripe's signature.
const SECRET = 'whsec_test', body = '{"type":"x"}', t = 1798000000;
const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
const sig = [...new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${t}.${body}`)))].map((b) => b.toString(16).padStart(2, '0')).join('');
assert.equal(await signatureOk(SECRET, `t=${t},v1=${sig}`, body, t * 1000), true);
assert.equal(await signatureOk(SECRET, `t=${t},v1=bad,v1=${sig}`, body, t * 1000), true, 'any v1 may match');
assert.equal(await signatureOk(SECRET, `t=${t},v1=${sig}`, body + ' ', t * 1000), false, 'body changed');
assert.equal(await signatureOk(SECRET, `t=${t},v1=${sig}`, body, (t + 600) * 1000), false, 'too old');
assert.equal(await signatureOk('other', `t=${t},v1=${sig}`, body, t * 1000), false);
assert.equal(await signatureOk(SECRET, null, body, t * 1000), false);

// The endpoints, with the database and Stripe stood in for.
const env = { STRIPE_SECRET_KEY: 'sk_test', STRIPE_WEBHOOK_SECRET: SECRET };
const req = (path, b, auth = 'tok') => new Request(`https://host${path}`, { method: 'POST', headers: { origin: 'https://app.preserve.studio', ...(auth ? { authorization: `Bearer ${auth}` } : {}) }, body: typeof b === 'string' ? b : JSON.stringify(b) });
const signedIn = async (tok) => (tok === 'tok' ? { id: 'u1' } : null);
const said = [];
const sql = (answers = {}) => async (strings, ...vals) => {
  const q = strings.join('?'); said.push({ q, vals });
  for (const [k, v] of Object.entries(answers)) if (q.includes(k)) { if (v instanceof Error) throw v; return v; }
  return [{}];
};
const stripeSaid = [];
const fake = (answer, status = 200) => async (url, init) => { stripeSaid.push({ url, init }); return Response.json(answer, { status }); };

let r = await checkout(req('/checkout', { copy: 'k7f2qx9m', version: 2, pack: 0 }), env, { sql: sql({ checkout_open: [{ o }] }), signedIn, f: fake({ id: 'cs_1', url: 'https://checkout.stripe.com/x', customer: 'cus_9' }) });
assert.equal(r.status, 200); assert.equal((await r.json()).url, 'https://checkout.stripe.com/x');
assert.equal(r.headers.get('access-control-allow-origin'), 'https://app.preserve.studio');
assert.deepEqual(said[0].vals, ['u1', 'k7f2qx9m', 2, 0]);
assert.deepEqual(said[1].vals, ['p1', 'cs_1', 'cus_9'], 'session and customer kept');
assert.equal(stripeSaid[0].init.headers['idempotency-key'], 'checkout-p1');
assert.match(stripeSaid[0].init.body.toString(), /line_items%5B0%5D%5Bprice_data%5D%5Bunit_amount%5D=2500/);
r = await checkout(req('/checkout', { copy: 'k7f2qx9m' }, null), env, { sql: sql(), signedIn });
assert.equal(r.status, 401);
r = await checkout(req('/checkout', { copy: 'k7f2qx9m' }), env, { sql: sql({ checkout_open: new Error('not-ready') }), signedIn });
assert.equal(r.status, 422); assert.equal((await r.json()).error, 'not-ready');
said.length = 0;
r = await checkout(req('/checkout', { copy: 'k7f2qx9m' }), env, { sql: sql({ checkout_open: [{ o }] }), signedIn, f: fake({ error: { message: 'nope' } }, 400) });
assert.equal(r.status, 502); assert.ok(said.some((x) => x.q.includes('checkout_expired')), 'a failed checkout gives the balance back');
r = await checkout(req('/checkout', {}), {}, { sql: sql(), signedIn });
assert.equal(r.status, 503, 'off until its secrets are set');

// Stripe's notices.
const notice = async (ev, signed = true) => {
  const b = JSON.stringify(ev), now = Date.now(), ts = Math.floor(now / 1000);
  const sg = [...new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${ts}.${b}`)))].map((x) => x.toString(16).padStart(2, '0')).join('');
  return new Request('https://host/stripe', { method: 'POST', headers: { 'stripe-signature': signed ? `t=${ts},v1=${sg}` : 't=1,v1=x' }, body: b });
};
said.length = 0;
r = await stripeNotice(await notice({ type: 'checkout.session.completed', data: { object: { id: 'cs_1', payment_status: 'paid', payment_intent: 'pi_1', amount_total: 3640 } } }), env, { sql: sql() });
assert.equal(r.status, 200); assert.deepEqual(said[0].vals, ['cs_1', 'pi_1', 3640]); assert.match(said[0].q, /checkout_paid/);
said.length = 0;
await stripeNotice(await notice({ type: 'checkout.session.completed', data: { object: { id: 'cs_1', payment_status: 'unpaid' } } }), env, { sql: sql() });
assert.equal(said.length, 0, 'not paid yet: nothing');
await stripeNotice(await notice({ type: 'checkout.session.expired', data: { object: { id: 'cs_2' } } }), env, { sql: sql() });
assert.match(said[0].q, /checkout_expired/);
await stripeNotice(await notice({ type: 'charge.refunded', data: { object: { payment_intent: 'pi_1' } } }), env, { sql: sql() });
assert.match(said[1].q, /refund_seen/);
r = await stripeNotice(await notice({ type: 'checkout.session.completed', data: { object: {} } }, false), env, { sql: sql() });
assert.equal(r.status, 400, 'unsigned notices turned away');
r = await stripeNotice(await notice({ type: 'checkout.session.completed', data: { object: { id: 'cs_x', payment_status: 'paid' } } }), env, { sql: sql({ checkout_paid: new Error('not-found') }) });
assert.equal(r.status, 200, 'not ours: ignored');
r = await stripeNotice(await notice({ type: 'checkout.session.completed', data: { object: { id: 'cs_x', payment_status: 'paid' } } }), env, { sql: sql({ checkout_paid: new Error('boom') }) });
assert.equal(r.status, 500, 'Stripe retries');

// Unaccept.
stripeSaid.length = 0;
r = await unaccept(req('/unaccept', { copy: 'k7f2qx9m' }), env, { sql: sql({ unaccept_copy: [{ u: { refund_cents: 3640, payment: 'pi_1', back: 0 } }] }), signedIn, f: fake({ id: 're_1' }) });
assert.equal((await r.json()).refund_cents, 3640);
assert.match(stripeSaid[0].url, /refunds$/); assert.match(stripeSaid[0].init.body.toString(), /amount=3640/);
assert.equal(stripeSaid[0].init.headers['idempotency-key'], 'unaccept-k7f2qx9m');
stripeSaid.length = 0;
r = await unaccept(req('/unaccept', { copy: 'k7f2qx9m' }), env, { sql: sql({ unaccept_copy: [{ u: { refund_cents: 0, payment: null, back: 1 } }] }), signedIn, f: fake({}) });
assert.equal((await r.json()).back, 1); assert.equal(stripeSaid.length, 0, 'nothing to refund');
let alerted = null;
r = await unaccept(req('/unaccept', { copy: 'k7f2qx9m' }), env, { sql: sql({ unaccept_copy: [{ u: { refund_cents: 500, payment: 'pi_2', back: 1 } }] }), signedIn, f: fake({ error: { message: 'no' } }, 400), alert: async (a) => { alerted = a; } });
assert.equal(r.status, 200); assert.match(alerted.subject, /refund failed/);
r = await unaccept(req('/unaccept', { copy: 'k7f2qx9m' }), env, { sql: sql({ unaccept_copy: new Error('too-late') }), signedIn });
assert.equal((await r.json()).error, 'too-late');
console.log('payments: all checks pass');
