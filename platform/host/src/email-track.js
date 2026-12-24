// Email numbers (Jeremy, 2026-12-24; database side in platform/schema-tracking.sql): opens, clicks, unsubscribes,
// bounces and spam complaints for every email we send through Resend.
//   - Each send is logged with our own id and Resend's (logSend, or sendTracked for outreach and marketing).
//   - POST /resend-webhook: Resend's delivery reports, checked against RESEND_WEBHOOK_SECRET (Resend signs them the
//     Svix way), stored once each.
//   - GET /unsubscribe?t=<token>: a page with one button (a link scanner opening the link must not unsubscribe anyone);
//     POST /unsubscribe?t=<token>: the button, and mail apps' one-click unsubscribe (RFC 8058).
// Outreach and marketing emails carry the List-Unsubscribe headers and a link in the body; product emails about a
// person's own Preserve don't need them.
import { FROM, REPLY_TO } from './email-start.js';

// Where the unsubscribe link points (app/config.js HOST); HOST_URL overrides it once the host has an address of ours.
export const HOST_URL = 'https://preserve-runner.jeremy-schwartz.workers.dev';
const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
async function hmacHex(secret, text) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, enc.encode(text)));
}
const same = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };

// Resend's report signature: base64 HMAC-SHA256 of "<id>.<timestamp>.<body>" with the secret after "whsec_",
// base64-decoded. The header can hold several "v1,<sig>" separated by spaces. Five minutes' leeway on the time.
export async function verifyWebhook(secret, headers, body, now = Date.now()) {
  const id = headers.get('svix-id'), ts = headers.get('svix-timestamp'), sigs = headers.get('svix-signature');
  if (!secret || !id || !ts || !sigs) return false;
  if (!/^\d+$/.test(ts) || Math.abs(now / 1000 - Number(ts)) > 300) return false;
  const raw = Uint8Array.from(atob(secret.replace(/^whsec_/, '')), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('raw', raw, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const want = b64(await crypto.subtle.sign('HMAC', key, enc.encode(`${id}.${ts}.${body}`)));
  return sigs.split(' ').some((s) => { const [v, sig] = s.split(','); return v === 'v1' && sig && same(sig, want); });
}

const TYPES = ['delivered', 'delivery_delayed', 'opened', 'clicked', 'bounced', 'complained', 'failed', 'suppressed'];
export async function resendWebhook(req, env, { sql }) {
  if (req.method !== 'POST') return new Response(null, { status: 405 });
  const body = await req.text();
  if (!(await verifyWebhook(env.RESEND_WEBHOOK_SECRET, req.headers, body))) return new Response(null, { status: 401 });
  let j; try { j = JSON.parse(body); } catch { return new Response(null, { status: 400 }); }
  const type = String(j?.type || '').replace(/^email\./, '');
  const rid = j?.data?.email_id;
  if (!TYPES.includes(type) || !rid) return new Response(null, { status: 204 });   // events we don't count
  const at = j?.data?.created_at || j?.created_at || null;
  await sql`select record_email_event(${req.headers.get('svix-id')}, ${rid}, ${type}, ${at}, ${j?.data?.click?.link || null})`;
  return new Response(null, { status: 204 });
}

// The unsubscribe token: our send id and its signature.
export const unsubToken = async (secret, sid) => `${sid}.${(await hmacHex(secret, `unsub:${sid}`)).slice(0, 32)}`;
export async function readUnsubToken(secret, t) {
  const m = /^([A-Za-z0-9-]{8,64})\.([0-9a-f]{32})$/.exec(String(t || ''));
  if (!m) return null;
  return same(m[2], (await hmacHex(secret, `unsub:${m[1]}`)).slice(0, 32)) ? m[1] : null;
}
const page = (title, text, form = '') => new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title></head>
<body style="margin:0;padding:48px 24px;background:#f6f5f2;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;color:#1d1d1b;font-size:16px;line-height:1.5">
<div style="max-width:440px;margin:0 auto;background:#fff;border-radius:12px;padding:32px"><h1 style="font-size:20px;margin:0 0 12px">${title}</h1><p style="margin:0 0 16px">${text}</p>${form}</div></body></html>`,
{ headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });

export async function unsubscribe(req, env, { sql }) {
  const t = new URL(req.url).searchParams.get('t');
  const sid = env.EMAIL_LINK_SECRET ? await readUnsubToken(env.EMAIL_LINK_SECRET, t) : null;
  if (!sid) return page('This link doesn’t work', 'Reply to the email you got and we’ll take you off the list by hand.');
  if (req.method === 'POST') {
    const [r] = await sql`select unsubscribe_email(${sid}, ${(await req.text()).includes('One-Click') ? 'one-click' : 'link'}) as e`;
    return page('You’re unsubscribed', r?.e ? 'We won’t send you emails like that one again. Emails about Preserves you make still come to you.' : 'We couldn’t find that email, but you won’t hear from us again. Reply to it if you do.');
  }
  return page('Unsubscribe', 'Stop emails like this one from Preserve?',
    `<form method="post"><button style="background:#1d1d1b;color:#fff;border:0;border-radius:8px;padding:12px 20px;font-size:16px;font-weight:600;cursor:pointer">Unsubscribe</button></form>`);
}

// Log any send we made through Resend (its answer holds the id). Never throws: the email has gone either way.
export async function logSend(sql, { sid = crypto.randomUUID(), rid, kind, tactic = null, to, studio = null, copy = null }) {
  try { await sql`select record_email_send(${sid}, ${rid || null}, ${kind}, ${tactic}, ${to}, ${studio}, ${copy})`; }
  catch (e) { console.error('email not logged:', e.message); }
}

// An outreach or marketing email: skipped if the address unsubscribed; carries the unsubscribe headers and, where the
// body says {{unsubscribe}}, the link. Answers { sent, id } or { skipped: 'unsubscribed' }.
export async function sendTracked(env, sql, { kind, tactic, to, from, replyTo, subject, text, html, studio, copy }, f = fetch) {
  const [{ ok }] = await sql`select may_email(${to}) as ok`;
  if (!ok) return { skipped: 'unsubscribed' };
  const sid = crypto.randomUUID();
  const link = `${env.HOST_URL || HOST_URL}/unsubscribe?t=${await unsubToken(env.EMAIL_LINK_SECRET, sid)}`;
  const fill = (s) => (s ? s.replaceAll('{{unsubscribe}}', link) : s);
  const r = await f('https://api.resend.com/emails', {
    method: 'POST', signal: AbortSignal.timeout(10000),
    headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json', 'idempotency-key': `${kind}-${sid}` },
    body: JSON.stringify({ from: from || FROM, reply_to: replyTo || REPLY_TO, to: [to], subject, text: fill(text), html: fill(html),
      headers: { 'List-Unsubscribe': `<${link}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } }),
  });
  if (!r.ok) throw new Error(`${r.status} ${(await r.text()).slice(0, 200)}`);
  const { id } = await r.json();
  await logSend(sql, { sid, rid: id, kind, tactic, to, studio, copy });
  return { sent: true, id };
}
