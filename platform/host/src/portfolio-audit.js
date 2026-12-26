// The free Portfolio Audit's front door (database side: platform/schema-portfolio-audit.sql; the audit itself:
// harness/portfolio-audit.mjs, run by the runner).
//   POST /audit { email, portfolio, turnstile, from, company } from preserve.studio's audit form: a bot check
//   (Cloudflare Turnstile), then request_portfolio_audit, which holds the caps. `company` is the hidden field only bots
//   fill. What we keep beside the request: the page it came from, the visitor's country and the consent wording shown
//   (the record Jeremy chose on 2026-11-09), and a one-way stand-in for the network address, never the address itself.
// Off until TURNSTILE_SECRET and EMAIL_LINK_SECRET are set (the same secrets as starting a Preserve by email).
import { OK_URL, LOCAL } from './page-check.js';
import { verifyTurnstile, ipKey } from './email-start.js';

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
