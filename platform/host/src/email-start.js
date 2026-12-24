// Starting a Preserve with just an email, and the "Preserve is ready" email (Jeremy, 2026-12-22; database side in
// platform/schema-email-start.sql).
//   - POST /start { email, url, pages, turnstile } from the app's "Where should we send your Preserve?" step: a bot
//     check (Cloudflare Turnstile), then start_by_email, which holds the caps. Answers { token } for the waiting page.
//   - The minute check sends the ready email to each new Preserve that has reached review (sendReadyEmails). An address
//     with no account gets its account first, so the link can sign them in.
//   - The email's link is https://app.preserve.studio/?ready=<signed token>. The app posts the token to
//     POST /ready-link, which makes a fresh one-time sign-in for that moment (sign-in links expire in an hour, and the
//     email may be opened days later) and answers { token_hash, copy } for the app to sign in with.
// Off until the secrets are set: TURNSTILE_SECRET for /start; RESEND_API_KEY, SUPABASE_SECRET_KEY and EMAIL_LINK_SECRET
// for the ready email and its link.
import { ORIGINS, OK_URL, LOCAL } from './page-check.js';
import { logSend } from './email-track.js';

export const APP = 'https://app.preserve.studio';
export const FROM = 'Preserve <hello@mail.preserve.studio>';
export const REPLY_TO = 'hello@preserve.studio';
export const LINK_DAYS = 14;   // the ready email's link signs in for this long; after that, the sign-in screen

export const startOn = (env) => !!(env.TURNSTILE_SECRET && env.EMAIL_LINK_SECRET);
export const readyOn = (env) => !!(env.RESEND_API_KEY && env.SUPABASE_SECRET_KEY && env.EMAIL_LINK_SECRET && env.SUPABASE_URL);

const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
async function hmac(secret, text) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, enc.encode(text)));
}
// A one-way stand-in for the network address, so the caps can count it without keeping it.
export const ipKey = async (secret, ip) => (ip ? (await hmac(secret, `ip:${ip}`)).slice(0, 32) : null);

// The ready email's token: copy id, expiry, signature.
export async function linkToken(secret, copyId, now = Date.now()) {
  const exp = Math.floor(now / 1000) + LINK_DAYS * 86400;
  return `${copyId}.${exp}.${(await hmac(secret, `ready:${copyId}.${exp}`)).slice(0, 40)}`;
}
// The copy id, 'expired', or null (not ours).
export async function readLinkToken(secret, token, now = Date.now()) {
  const m = /^([a-z0-9]{4,20})\.(\d{9,11})\.([0-9a-f]{40})$/.exec(String(token || ''));
  if (!m) return null;
  const want = (await hmac(secret, `ready:${m[1]}.${m[2]}`)).slice(0, 40);
  let diff = 0; for (let i = 0; i < 40; i++) diff |= want.charCodeAt(i) ^ m[3].charCodeAt(i);
  if (diff) return null;
  return Number(m[2]) * 1000 < now ? 'expired' : m[1];
}

const corsFor = (req) => {
  const origin = req.headers.get('origin') || '';
  return ORIGINS.includes(origin) ? { 'access-control-allow-origin': origin, 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'POST', vary: 'origin' } : {};
};
const reply = (req, body, status = 200) => Response.json(body, { status, headers: { ...corsFor(req), 'cache-control': 'no-store' } });

// The database's refusals that the app turns into sentences (app/store-supabase.js).
export const START_CODES = ['bad-email', 'bad-url', 'bad-page', 'page-limit', 'starts-paused', 'busy-today', 'email-limit', 'email-busy', 'ip-limit', 'site-limit', 'daily-limit', 'plan-limit'];

export async function verifyTurnstile(env, token, ip, f = fetch) {
  if (!token) return false;
  const body = new FormData();
  body.append('secret', env.TURNSTILE_SECRET); body.append('response', String(token).slice(0, 2048));
  if (ip) body.append('remoteip', ip);
  const r = await f('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body, signal: AbortSignal.timeout(8000) });
  const j = await r.json().catch(() => ({}));
  return j.success === true;
}

// POST /start. db(): a postgres connection (closed by the caller's finally).
export async function startByEmail(req, env, { sql, f = fetch }) {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsFor(req) });
  if (!startOn(env)) return reply(req, { error: 'starts-paused' }, 503);
  let b; try { b = await req.json(); } catch { return reply(req, { error: 'bad-request' }, 400); }
  const email = String(b?.email || '').slice(0, 300), url = String(b?.url || '');
  const pages = Array.isArray(b?.pages) ? b.pages.slice(0, 20).map(String) : [];
  if (url.length > 2000 || !OK_URL.test(url) || LOCAL.test(url)) return reply(req, { error: 'bad-url' }, 400);
  const ip = req.headers.get('cf-connecting-ip') || '';
  if (!(await verifyTurnstile(env, b?.turnstile, ip, f).catch(() => false))) return reply(req, { error: 'bot-check' }, 403);
  try {
    const [r] = await sql`select start_by_email(${email}, ${url}, ${pages}, ${await ipKey(env.EMAIL_LINK_SECRET, ip)}) as s`;
    return reply(req, { token: r.s.token });
  } catch (e) {
    const code = START_CODES.find((c) => c === e.message) || null;
    if (!code) console.error('start by email failed:', e.message);
    return reply(req, { error: code || 'failed' }, code ? 422 : 500);
  }
}

// Supabase's account service, with the secret key: make an account (no email from them), and a one-time sign-in.
const admin = (env, path, body, f) => f(`${env.SUPABASE_URL}/auth/v1/admin/${path}`, {
  method: 'POST', body: JSON.stringify(body), signal: AbortSignal.timeout(10000),
  headers: { apikey: env.SUPABASE_SECRET_KEY, authorization: `Bearer ${env.SUPABASE_SECRET_KEY}`, 'content-type': 'application/json' },
});
export async function ensureAccount(env, email, f = fetch) {
  const r = await admin(env, 'users', { email, email_confirm: false }, f);
  if (r.ok) return;
  const t = await r.text();
  if (r.status === 422 && /already|exists|registered/i.test(t)) return;   // made meanwhile (a Google sign-in, say)
  throw new Error(`account not made: ${r.status} ${t.slice(0, 200)}`);
}
export async function signInHash(env, email, copyId, f = fetch) {
  const r = await admin(env, 'generate_link', { type: 'magiclink', email, redirect_to: `${APP}/#/copy/${copyId}` }, f);
  const j = await r.json().catch(() => ({}));
  const h = j?.properties?.hashed_token || j?.hashed_token;
  if (!r.ok || !h) throw new Error(`sign-in not made: ${r.status} ${JSON.stringify(j).slice(0, 200)}`);
  return h;
}

// POST /ready-link { token } from the app. Answers { token_hash, copy } to sign in with, or { expired: true, email }
// so the sign-in screen can offer a new link to the same address.
export async function readyLink(req, env, { sql, f = fetch }) {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsFor(req) });
  if (!readyOn(env)) return reply(req, { error: 'off' }, 503);
  let b; try { b = await req.json(); } catch { return reply(req, { error: 'bad-request' }, 400); }
  const raw = String(b?.token || '');
  const got = await readLinkToken(env.EMAIL_LINK_SECRET, raw);
  if (!got) return reply(req, { error: 'bad-link' }, 400);
  const cid = got === 'expired' ? raw.split('.')[0] : got;
  const [t] = await sql`select * from ready_link_target(${cid})`;
  if (!t?.email) return reply(req, { error: 'gone' }, 404);
  if (got === 'expired') return reply(req, { expired: true, email: t.email });
  try {
    if (t.needs_account) await ensureAccount(env, t.email, f);
    return reply(req, { token_hash: await signInHash(env, t.email, cid, f), copy: cid });
  } catch (e) { console.error('ready link failed:', e.message); return reply(req, { error: 'failed' }, 500); }
}

// The ready email (wording from the Preserve emails doc, "Your Preserve is ready to review"; Jeremy approves changes
// there). site: the client site's name as people say it, from the Preserve's title or its address.
const escHtml = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const siteName = (row) => {
  const t = String(row.title || '').split(/\s[|–—-]\s/)[0].trim();
  return t || new URL(row.url).hostname.replace(/^www\./, '');
};
export function readyEmail(row, link) {
  const site = siteName(row), first = String(row.person_name || '').trim().split(/\s+/)[0];
  const hi = first && !first.includes('@') ? `Hi ${first},` : 'Hi,';
  const lines = [
    `Your Preserve of ${site} is ready. Take a look at the desktop and phone versions, check anything we flagged, and answer any font questions. Nobody else can see it yet.`,
    'If something isn’t right, pin it and ask for a refinement. When you’re happy, press Accept Preserve and it goes Live.',
  ];
  const subject = `Your Preserve of ${site} is ready to review`;
  const text = `${hi}\n\n${lines.join('\n\n')}\n\nReview your Preserve: ${link}\n\nThanks,\nJeremy\n`;
  const html = `<!doctype html><html><body style="margin:0;padding:24px;background:#f6f5f2;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;color:#1d1d1b;font-size:16px;line-height:1.5">
<div style="display:none;max-height:0;overflow:hidden">Take a look on desktop and phone, then accept it.</div>
<div style="max-width:520px;margin:0 auto;background:#fff;border-radius:12px;padding:32px">
<p style="margin:0 0 16px">${escHtml(hi)}</p>
${lines.map((l) => `<p style="margin:0 0 16px">${escHtml(l)}</p>`).join('\n')}
<p style="margin:24px 0"><a href="${escHtml(link)}" style="display:inline-block;background:#1d1d1b;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:600">Review your Preserve</a></p>
<p style="margin:0">Thanks,<br>Jeremy</p>
</div></body></html>`;
  return { subject, text, html };
}

export async function sendReadyEmails(env, sql, f = fetch) {
  const rows = await sql`select * from ready_email_outbox()`;
  for (const row of rows) {
    try {
      if (row.needs_account) await ensureAccount(env, row.email, f);
      const link = `${APP}/?ready=${await linkToken(env.EMAIL_LINK_SECRET, row.copy_id)}`;
      const m = readyEmail(row, link);
      const r = await f('https://api.resend.com/emails', {
        method: 'POST', signal: AbortSignal.timeout(10000),
        // One email per Preserve even if this runs twice before it's marked sent.
        headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json', 'idempotency-key': `ready-${row.copy_id}` },
        body: JSON.stringify({ from: env.EMAIL_FROM || FROM, reply_to: REPLY_TO, to: [row.email], subject: m.subject, text: m.text, html: m.html }),
      });
      if (!r.ok) throw new Error(`${r.status} ${(await r.text()).slice(0, 200)}`);
      await sql`select mark_ready_emailed(${row.copy_id})`;
      await logSend(sql, { rid: (await r.json().catch(() => ({}))).id, kind: 'ready', to: row.email, copy: row.copy_id });
      console.log('ready email sent:', row.copy_id);
    } catch (e) { console.error('ready email not sent:', row.copy_id, e.message); }
  }
  return rows.length;
}

// The refinement emails (schema-refine-email.sql), one for each round that finishes. Wording from the Preserve emails
// doc, "Your refinement is ready" and "This refinement didn't finish"; Jeremy approves changes there. The issue lists
// use review's own words, "Appear fixed" and "Do not appear fixed".
function emailPage({ preview, hi, blocks, button, link, signoff }) {
  const p = (t) => `<p style="margin:0 0 16px">${escHtml(t)}</p>`;
  const body = blocks.map((b) => (Array.isArray(b)
    ? `<ul style="margin:0 0 16px;padding-left:22px">${b.map((t) => `<li style="margin:0 0 6px">${escHtml(t)}</li>`).join('')}</ul>`
    : p(b))).join('\n');
  const lines = blocks.map((b, i) => (Array.isArray(b) ? b.map((t) => `- ${t}`).join('\n') : b) + (Array.isArray(blocks[i + 1]) ? '\n' : '\n\n')).join('');
  const text = `${hi}\n\n${lines}${button ? `${button}: ${link}\n\n` : ''}${signoff.join('\n')}\n`;
  const html = `<!doctype html><html><body style="margin:0;padding:24px;background:#f6f5f2;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;color:#1d1d1b;font-size:16px;line-height:1.5">
<div style="display:none;max-height:0;overflow:hidden">${escHtml(preview)}</div>
<div style="max-width:520px;margin:0 auto;background:#fff;border-radius:12px;padding:32px">
${p(hi)}
${body}
${button ? `<p style="margin:24px 0"><a href="${escHtml(link)}" style="display:inline-block;background:#1d1d1b;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:600">${escHtml(button)}</a></p>` : ''}
<p style="margin:0">${signoff.map(escHtml).join('<br>')}</p>
</div></body></html>`;
  return { text, html };
}

export function refineEmail(row, link) {
  const site = siteName(row), first = String(row.person_name || '').trim().split(/\s+/)[0];
  const hi = first && !first.includes('@') ? `Hi ${first},` : 'Hi,';
  if (row.kind === 'failed') {
    const subject = `Your refinement of ${site} didn’t finish`;
    return { subject, ...emailPage({ preview: 'We’re investigating. No action needed.', hi, signoff: ['Sorry about this,', 'Jeremy'],
      blocks: [`This refinement of ${site} didn’t finish and we’re investigating. We’ll email you as soon as it’s sorted. You don’t need to do anything.`] }) };
  }
  const fixed = row.fixed || [], open = row.open || [];
  const blocks = [`We’ve finished the refinement of your Preserve of ${site}.`];
  if (fixed.length) blocks.push('Appear fixed:', fixed);
  if (open.length) blocks.push('Do not appear fixed:', open);
  blocks.push(open.length
    ? 'Take another look. If it’s right, press Accept Preserve. If something’s still off, mark it “Issue is not fixed” and press Request Manual Review, and our team will take it from there.'
    : 'Take another look. If it’s right, press Accept Preserve.');
  const preview = fixed.length || open.length ? `${fixed.length} appear fixed, ${open.length} still open. Take a look.` : 'Take a look on desktop and phone.';
  return { subject: `Your refinement of ${site} is ready`, ...emailPage({ preview, hi, blocks, button: 'Review your Preserve', link, signoff: ['Thanks,', 'Jeremy'] }) };
}

export async function sendRefineEmails(env, sql, f = fetch) {
  const rows = await sql`select * from refine_email_outbox()`;
  for (const row of rows) {
    try {
      const link = `${APP}/?ready=${await linkToken(env.EMAIL_LINK_SECRET, row.copy_id)}`;
      const m = refineEmail(row, link);
      const r = await f('https://api.resend.com/emails', {
        method: 'POST', signal: AbortSignal.timeout(10000),
        // One email per round even if this runs twice before it's marked sent.
        headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json', 'idempotency-key': `refine-${row.job_id}` },
        body: JSON.stringify({ from: env.EMAIL_FROM || FROM, reply_to: REPLY_TO, to: [row.email], subject: m.subject, text: m.text, html: m.html }),
      });
      if (!r.ok) throw new Error(`${r.status} ${(await r.text()).slice(0, 200)}`);
      await sql`select mark_refine_emailed(${row.job_id})`;
      await logSend(sql, { rid: (await r.json().catch(() => ({}))).id, kind: 'refine', to: row.email, copy: row.copy_id });
      console.log('refine email sent:', row.copy_id, row.round, row.kind);
    } catch (e) { console.error('refine email not sent:', row.copy_id, e.message); }
  }
  return rows.length;
}
