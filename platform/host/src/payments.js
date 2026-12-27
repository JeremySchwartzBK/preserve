// Paying for Preserves through Stripe's own checkout page (database side and the rules in platform/schema-payments.sql;
// plan: https://claude.ai/artifact/Ey61Pzb3bks5o9hP2tqc61).
//   - POST /checkout { copy, version, pack } from the app, signed in: opens a Stripe checkout for accepting that Preserve
//     (pack 0: one Preserve; else a pack, whose first goes to it), or with no copy, for buying a pack ahead. Answers
//     { url } to send the person to. Prices come from the database, so Stripe needs no products set up.
//   - POST /stripe: Stripe's notices (checkout.session.completed / expired, charge.refunded), checked against the
//     webhook's signing secret. A paid checkout accepts the Preserve or adds the pack to the balance.
//   - POST /unaccept { copy } from the app, signed in, within the Unaccept window: the Preserve goes offline and any
//     money owed back is refunded on the card it came from.
//   - The minute check settles payments past their Unaccept window (payments_sweep).
// Off until STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET are set; and Accept asks for payment only once
// payment_settings.paying_from is set in the database. STRIPE_TAX=on adds sales tax (Stripe Tax).
import { ORIGINS } from './page-check.js';
import { APP } from './email-start.js';

export const payOn = (env) => !!(env.STRIPE_SECRET_KEY && env.STRIPE_WEBHOOK_SECRET);
const STRIPE = 'https://api.stripe.com/v1';

const cors = (req) => {
  const origin = req.headers.get('origin') || '';
  return ORIGINS.includes(origin) ? { 'access-control-allow-origin': origin, 'access-control-allow-headers': 'content-type, authorization', 'access-control-allow-methods': 'POST', vary: 'origin' } : {};
};
const reply = (req, body, status = 200) => Response.json(body, { status, headers: { ...cors(req), 'cache-control': 'no-store' } });

// Stripe takes form fields with bracketed names: line_items[0][price_data][unit_amount]=2500.
export function form(obj, prefix = '', out = new URLSearchParams()) {
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue;
    const key = prefix ? `${prefix}[${k}]` : k;
    if (typeof v === 'object') form(v, key, out); else out.append(key, String(v));
  }
  return out;
}

export async function stripe(env, path, fields, { f = fetch, idem } = {}) {
  const r = await f(`${STRIPE}/${path}`, {
    method: 'POST', body: form(fields), signal: AbortSignal.timeout(15000),
    headers: { authorization: `Bearer ${env.STRIPE_SECRET_KEY}`, 'content-type': 'application/x-www-form-urlencoded', ...(idem ? { 'idempotency-key': idem } : {}) },
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`stripe ${path}: ${r.status} ${j?.error?.message || ''}`.trim());
  return j;
}

// What goes on Stripe's page, from checkout_open's answer (o). back: where Stripe sends them afterwards.
export function sessionFields(o, env) {
  const back = o.copy ? `${APP}/#/copy/${o.copy}` : `${APP}/#/`;
  return {
    mode: 'payment',
    client_reference_id: o.purchase,
    metadata: { purchase: o.purchase, studio: o.studio, copy: o.copy || '' },
    payment_intent_data: { metadata: { purchase: o.purchase, studio: o.studio, copy: o.copy || '' } },
    ...(o.customer ? { customer: o.customer, customer_update: { address: 'auto', name: 'auto' } } : { customer_creation: 'always', customer_email: o.email || undefined }),
    line_items: Object.fromEntries(o.lines.map((l, i) => [i, { quantity: l.qty, price_data: { currency: o.currency, unit_amount: l.cents, product_data: { name: String(l.name).slice(0, 250) } } }])),
    ...(env.STRIPE_TAX === 'on' ? { automatic_tax: { enabled: true } } : {}),
    // The app finishes the story from here: "Finishing up your payment..." until the notice has come in.
    success_url: `${APP}/?paid=${o.purchase}${back.slice(APP.length + 1)}`,
    cancel_url: `${APP}/?unpaid=${o.purchase}${back.slice(APP.length + 1)}`,
  };
}

// Stripe-Signature: t=<seconds>,v1=<hex HMAC-SHA256 of "<t>.<body>">. Five minutes' leeway, as Stripe advises.
const enc = new TextEncoder();
export async function signatureOk(secret, header, body, now = Date.now()) {
  const parts = Object.fromEntries(String(header || '').split(',').map((p) => p.split('=')).filter((p) => p.length === 2).map(([k, v]) => [k.trim(), v]));
  const sigs = String(header || '').split(',').filter((p) => p.startsWith('v1=')).map((p) => p.slice(3));
  const t = Number(parts.t);
  if (!t || !sigs.length || Math.abs(now / 1000 - t) > 300) return false;
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const want = [...new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(`${t}.${body}`)))].map((b) => b.toString(16).padStart(2, '0')).join('');
  return sigs.some((s) => s.length === want.length && [...s].reduce((d, c, i) => d | (c.charCodeAt(0) ^ want.charCodeAt(i)), 0) === 0);
}

// The database's refusals that the app turns into sentences (app/store-supabase.js).
export const PAY_CODES = ['not-found', 'not-ready', 'with-our-team', 'no-such-version', 'not-paying', 'unlimited', 'bad-pack', 'nothing-to-pay', 'already-unaccepted', 'not-paid', 'too-late'];
const codeOf = (e) => PAY_CODES.find((c) => c === e.message) || null;
const bearer = (req) => (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '') || null;

// POST /checkout
export async function checkout(req, env, { sql, signedIn, f = fetch }) {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(req) });
  if (!payOn(env)) return reply(req, { error: 'not-paying' }, 503);
  const who = await signedIn(bearer(req));
  if (!who?.id) return reply(req, { error: 'not-signed-in' }, 401);
  let b; try { b = await req.json(); } catch { return reply(req, { error: 'bad-request' }, 400); }
  const cid = b?.copy ? String(b.copy).slice(0, 20) : null;
  const ver = cid ? Number(b.version) || null : null, pack = Math.max(0, Math.min(1000, Number(b?.pack) || 0));
  let o;
  try { [{ o }] = await sql`select checkout_open(${who.id}, ${cid}, ${ver}, ${pack}) as o`; }
  catch (e) { const code = codeOf(e); if (!code) console.error('checkout open failed:', e.message); return reply(req, { error: code || 'failed' }, code ? 422 : 500); }
  try {
    const s = await stripe(env, 'checkout/sessions', sessionFields(o, env), { f, idem: `checkout-${o.purchase}` });
    await sql`select checkout_session(${o.purchase}::uuid, ${s.id}, ${typeof s.customer === 'string' ? s.customer : null})`;
    return reply(req, { url: s.url });
  } catch (e) {
    console.error('checkout failed:', e.message);
    // Nothing was paid; a Preserve kept from the balance goes back at once.
    await sql`select checkout_session(${o.purchase}::uuid, ${'failed-' + o.purchase}, null)`.catch(() => {});
    await sql`select checkout_expired(${'failed-' + o.purchase})`.catch(() => {});
    return reply(req, { error: 'failed' }, 502);
  }
}

// POST /stripe
export async function stripeNotice(req, env, { sql, now = Date.now() }) {
  if (!payOn(env)) return new Response(null, { status: 503 });
  const body = await req.text();
  if (!(await signatureOk(env.STRIPE_WEBHOOK_SECRET, req.headers.get('stripe-signature'), body, now))) return new Response(null, { status: 400 });
  let ev; try { ev = JSON.parse(body); } catch { return new Response(null, { status: 400 }); }
  const o = ev?.data?.object || {};
  try {
    if (ev.type === 'checkout.session.completed' || ev.type === 'checkout.session.async_payment_succeeded') {
      if (o.payment_status === 'paid') await sql`select checkout_paid(${o.id}, ${typeof o.payment_intent === 'string' ? o.payment_intent : o.payment_intent?.id || null}, ${o.amount_total ?? null})`;
    } else if (ev.type === 'checkout.session.expired') {
      await sql`select checkout_expired(${o.id})`;
    } else if (ev.type === 'charge.refunded') {
      if (o.payment_intent) await sql`select refund_seen(${o.payment_intent})`;
    }
  } catch (e) {
    // A checkout that isn't ours (another app on the same Stripe account) is fine to ignore; anything else, Stripe
    // retries for three days.
    if (e.message === 'not-found') return Response.json({ ignored: true });
    console.error('stripe notice failed:', ev.type, e.message);
    return new Response(null, { status: 500 });
  }
  return Response.json({ ok: true });
}

// POST /unaccept
export async function unaccept(req, env, { sql, signedIn, f = fetch, alert = async () => {} }) {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(req) });
  if (!payOn(env)) return reply(req, { error: 'not-paying' }, 503);
  const who = await signedIn(bearer(req));
  if (!who?.id) return reply(req, { error: 'not-signed-in' }, 401);
  let b; try { b = await req.json(); } catch { return reply(req, { error: 'bad-request' }, 400); }
  const cid = String(b?.copy || '').slice(0, 20);
  let u;
  try { [{ u }] = await sql`select unaccept_copy(${who.id}, ${cid}) as u`; }
  catch (e) { const code = codeOf(e); if (!code) console.error('unaccept failed:', e.message); return reply(req, { error: code || 'failed' }, code ? 422 : 500); }
  if (u.refund_cents > 0 && u.payment) {
    try { await stripe(env, 'refunds', { payment_intent: u.payment, amount: u.refund_cents, metadata: { copy: cid, reason: 'unaccept' } }, { f, idem: `unaccept-${cid}` }); }
    catch (e) {
      // Already offline and off the Dashboard; the money is owed, so the team hears at once and refunds by hand.
      console.error('unaccept refund failed:', e.message);
      await alert({ subject: 'Preserve alert: an Unaccept refund failed', text: `Preserve ${cid} was unaccepted, but Stripe refused the refund of ${(u.refund_cents / 100).toFixed(2)} on ${u.payment}: ${e.message}\nRefund it by hand in Stripe.\n` }).catch(() => {});
    }
  }
  return reply(req, { refund_cents: u.refund_cents, back: u.back });
}

export const sweepPayments = async (sql) => { const [r] = await sql`select payments_sweep() as n`; return r.n; };
