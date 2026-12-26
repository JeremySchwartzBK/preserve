// The free Portfolio Audit's front door (database side: platform/schema-portfolio-audit.sql; the audit itself:
// harness/portfolio-audit.mjs, run by the runner).
//   POST /audit { email, portfolio, turnstile, from, company } from preserve.studio's audit form: a bot check
//   (Cloudflare Turnstile), then request_portfolio_audit, which holds the caps. `company` is the hidden field only bots
//   fill. What we keep beside the request: the page it came from, the visitor's country and the consent wording shown
//   (the record Jeremy chose on 2026-11-09), and a one-way stand-in for the network address, never the address itself.
// Off until TURNSTILE_SECRET and EMAIL_LINK_SECRET are set (the same secrets as starting a Preserve by email).
import { OK_URL, LOCAL } from './page-check.js';
import { verifyTurnstile, ipKey, emailPage, FROM, REPLY_TO } from './email-start.js';

export const SITE_ORIGINS = ['https://preserve.studio', 'https://www.preserve.studio', 'https://preserve-site-8ix.pages.dev'];
export const CONSENT = 'By giving us your email address, you consent to receiving marketing messages.';
export const auditOn = (env) => !!(env.TURNSTILE_SECRET && env.EMAIL_LINK_SECRET);
// The database's refusals, which the form turns into sentences.
export const AUDIT_CODES = ['audits-paused', 'bad-email', 'bad-url', 'email-limit', 'ip-limit'];

const okOrigin = (origin) => SITE_ORIGINS.includes(origin) || /^https:\/\/[a-z0-9-]+\.preserve-site-8ix\.pages\.dev$/.test(origin);
const corsFor = (req) => {
  const origin = req.headers.get('origin') || '';
  return okOrigin(origin) ? { 'access-control-allow-origin': origin, 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'POST', vary: 'origin' } : {};
};
const reply = (req, body, status = 200) => Response.json(body, { status, headers: { ...corsFor(req), 'cache-control': 'no-store' } });

export async function requestAudit(req, env, { sql, f = fetch }) {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsFor(req) });
  if (!auditOn(env)) return reply(req, { error: 'audits-paused' }, 503);
  let b; try { b = await req.json(); } catch { return reply(req, { error: 'bad-request' }, 400); }
  if (b?.company) return reply(req, { ok: true });   // a bot filled the hidden field: say yes, do nothing
  const email = String(b?.email || '').trim().slice(0, 300);
  let portfolio = String(b?.portfolio || '').trim();
  if (portfolio && !/^https?:\/\//i.test(portfolio)) portfolio = `https://${portfolio}`;
  if (portfolio.length > 500 || !OK_URL.test(portfolio) || LOCAL.test(portfolio)) return reply(req, { error: 'bad-url' }, 400);
  const ip = req.headers.get('cf-connecting-ip') || '';
  if (!(await verifyTurnstile(env, b?.turnstile, ip, f).catch(() => false))) return reply(req, { error: 'bot-check' }, 403);
  const source = { from: String(b?.from || '').slice(0, 300), country: req.cf?.country || null, consent: CONSENT, at: new Date().toISOString() };
  try {
    const [r] = await sql`select request_portfolio_audit(${email}, ${portfolio}, ${await ipKey(env.EMAIL_LINK_SECRET, ip)}, ${source}::jsonb) as a`;
    return reply(req, { ok: true, state: r.a.state });
  } catch (e) {
    const code = AUDIT_CODES.find((c) => c === e.message) || null;
    if (!code) console.error('portfolio audit request failed:', e.message);
    return reply(req, { error: code || 'failed' }, code ? 422 : 500);
  }
}

// The results email (wording DRAFT: the marketing thread's edits of 2026-12-26, waiting for Jeremy's approval). One
// email per report, sent from the minute check once audit_settings.emails_from is set; reports approved before then
// are never emailed. The report link is the site's /report/<secret> page.
export const REPORT = 'https://preserve.studio/report/';
export const PRIVATE_BETA = true;   // the audit is the beta waitlist sign-up; false once Preserve is open to all
const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
const num = (n) => (n < 10 ? WORDS[n] : String(n));
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return String(u || ''); } };
const and = (parts) => (parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`);

export function auditEmail(row, { beta = PRIVATE_BETA } = {}) {
  const c = row.counts || {};
  const n = (k) => Number(c[k] || 0);
  const match = n('intact') + n('small_changes'), redesigned = n('redesigned'), gone = n('gone'), unclear = n('unclear');
  const total = match + redesigned + gone + unclear, compared = total - unclear, lost = redesigned + gone;
  const subject = compared ? `Your portfolio audit: ${num(match)} of ${num(compared)} live sites still look like the screenshots of your work` : 'Your portfolio audit is ready';
  const blocks = [`We compared the ${total === 1 ? 'one live client site' : `${num(total)} live client sites`} in your portfolio (${hostOf(row.portfolio)}) with the screenshots of your work.`];
  if (lost) {
    const parts = [];
    if (redesigned) parts.push(`${num(redesigned)} ${redesigned === 1 ? 'has' : 'have'} already been redesigned`);
    if (gone) parts.push(`${num(gone)} ${gone === 1 ? 'is' : 'are'} gone`);
    blocks.push(`${cap(and(parts))}, so ${lost === 1 ? 'the version in your case study no longer exists' : 'the versions in your case studies no longer exist'} anywhere live.`);
  }
  if (match) blocks.push(match === 1 ? 'The one that still matches can become a Preserve before it changes too.' : `The ${num(match)} that still match can become Preserves before they change too.`);
  if (unclear) blocks.push(`We couldn’t compare ${num(unclear)}${unclear === 1 ? '' : ' of them'}; the report says why.`);
  if (row.other_platform) blocks.push('Preserve works with Squarespace today; Webflow and Shopify are next. We’ll tell you when yours is ready.');
  if (beta) blocks.push('Preserve is in private beta. You’re on the list, and we’re inviting designers in small groups. We’ll email you when your spot opens.');
  blocks.push('The report link works for 90 days.');
  const preview = lost ? `${cap(num(lost))} of your client sites ${lost === 1 ? 'has' : 'have'} changed since launch.` : 'See each live site beside your screenshot.';
  return { subject, ...emailPage({ preview, hi: 'Hi,', blocks, button: 'See your report', link: REPORT + row.secret,
    signoff: ['Jeremy Schwartz', 'Founder, Preserve'], footer: 'You’re getting this because you asked for a portfolio audit at preserve.studio.' }) };
}

export async function sendAuditEmails(env, sql, f = fetch) {
  const rows = await sql`select * from portfolio_audit_outbox()`;
  for (const row of rows) {
    try {
      const m = auditEmail(row);
      const r = await f('https://api.resend.com/emails', {
        method: 'POST', signal: AbortSignal.timeout(10000),
        // One email per report even if this runs twice before it's marked sent.
        headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json', 'idempotency-key': `audit-${row.id}` },
        body: JSON.stringify({ from: env.EMAIL_FROM || FROM, reply_to: REPLY_TO, to: [row.email], subject: m.subject, text: m.text, html: m.html }),
      });
      if (!r.ok) throw new Error(`${r.status} ${(await r.text()).slice(0, 200)}`);
      await sql`select mark_portfolio_audit_sent(${row.id})`;
      console.log('audit email sent:', row.id);
    } catch (e) { console.error('audit email not sent:', row.id, e.message); }
  }
  return rows.length;
}
