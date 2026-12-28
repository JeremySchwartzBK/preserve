// The free Portfolio Audit's front door (database side: platform/schema-portfolio-audit.sql; the audit itself:
// harness/portfolio-audit.mjs, run by the runner).
//   POST /audit { email, portfolio, turnstile, from, company } from preserve.studio's audit form: a bot check
//   (Cloudflare Turnstile), then request_portfolio_audit, which holds the caps. `company` is the hidden field only bots
//   fill. What we keep beside the request: the page it came from, the visitor's country and the consent wording shown
//   (the record Jeremy chose on 2026-11-09), and a one-way stand-in for the network address, never the address itself.
// Off until TURNSTILE_SECRET and EMAIL_LINK_SECRET are set (the same secrets as starting a Preserve by email).
import { OK_URL, LOCAL } from './page-check.js';
import { verifyTurnstile, ipKey, emailPage, FROM, REPLY_TO, APP, hmac, linkToken, ensureAccount } from './email-start.js';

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
export const REPORT_LINK = true;    // the small "See the full report" link at the bottom of the results email
export const PRIVATE_BETA = true;   // the audit is the beta waitlist sign-up; false once Preserve is open to all
const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
const num = (n) => (n < 10 ? WORDS[n] : String(n));
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return String(u || ''); } };
const and = (parts) => (parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`);

const siteOf = (title, url) => String(title || '').split(/\s[|–—-]\s/)[0].trim() || hostOf(url);

export function auditEmail(row, { beta = PRIVATE_BETA, preserveLink = null } = {}) {
  // Wording: the Preserve emails doc, "Your portfolio audit is ready" (Jeremy's draft of 2026-12-28).
  const c = row.counts || {};
  const n = (k) => Number(c[k] || 0);
  const match = n('intact') + n('small_changes'), redesigned = n('redesigned'), gone = n('gone'), unclear = n('unclear');
  const total = match + redesigned + gone + unclear, compared = total - unclear, lost = redesigned + gone;
  const subject = compared ? `Portfolio audit results: ${num(match)} of ${num(compared)} client sites look like screenshots` : 'Your portfolio audit is ready';
  const blocks = [`We compared the ${total === 1 ? 'one client site' : `${num(total)} client sites`} in your portfolio with the screenshots of your work. Here are the results:`];
  if (lost) {
    const parts = [];
    if (redesigned) parts.push(`${num(redesigned)} ${redesigned === 1 ? 'has' : 'have'} already been redesigned`);
    if (gone) parts.push(`${num(gone)} ${gone === 1 ? 'is' : 'are'} no longer live`);
    blocks.push(`${cap(parts.join(' and '))}. We’ve included the ${lost === 1 ? 'URL' : 'URLs'} at the bottom of this email.`);
  }
  if (match) blocks.push(match === 1 ? 'One live site still matches your screenshots.' : `${cap(num(match))} live sites still match your screenshots.`);
  // Sites we couldn't compare, so the numbers add up; the report says why for each.
  if (unclear) blocks.push(unclear === 1 ? 'We couldn’t compare one; the full report says why.' : `We couldn’t compare ${num(unclear)}; the full report says why.`);
  const made = row.preserve_copy && preserveLink;
  if (made) {
    blocks.push(`We’ve made a Preserve of ${siteOf(row.preserve_title, row.preserve_url)} for you, which you can review and accept below. You can also create an interactive tour that will give prospective clients a better sense of the strategic insights and creative decisions that went into the final product.`);
    blocks.push('(You have 14 days to accept your Preserve.)');
  } else if (beta) blocks.push('Preserve is in private beta. You’re on the waitlist, and we’ll email you as soon as it opens to everyone.');
  // The redesigned and gone sites, by name, with their addresses.
  const lostList = (row.lost || (row.projects || []).filter((p) => ['redesigned', 'gone'].includes(p.category)).map((p) => ({ client: p.client, url: p.liveUrl, category: p.category })))
    .filter((p) => p.url).map((p) => ({ text: p.client || hostOf(p.url), after: p.category === 'gone' ? ' (no longer live)' : ' (redesigned)', href: p.url }));
  const after = lostList.length ? [lostList.length === 1 ? 'The site that has changed:' : 'The sites that have changed:', lostList] : [];
  if (REPORT_LINK && row.secret) after.push({ text: 'See the full report', href: REPORT + row.secret });
  const preview = lost ? `${cap(num(lost))} of your client sites ${lost === 1 ? 'has' : 'have'} changed since launch.` : 'See each live site beside your screenshot.';
  return { subject, ...emailPage({ preview, hi: 'Hello,', blocks, after, button: made ? 'Review and accept your Preserve' : null, link: made ? preserveLink : null,
    signoff: ['The Preserve Team'], footer: 'You’re getting this because you asked for a portfolio audit at preserve.studio.' }) };
}

export async function sendAuditEmails(env, sql, f = fetch) {
  const rows = await sql`select * from portfolio_audit_outbox()`;
  for (const row of rows) {
    try {
      let preserveLink = null;
      if (row.preserve_copy) {
        if (row.needs_account) await ensureAccount(env, row.email, f);
        preserveLink = `${APP}/?ready=${await linkToken(env.EMAIL_LINK_SECRET, row.preserve_copy)}`;
      }
      const m = auditEmail(row, { preserveLink });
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

// Jeremy's quick check (2026-12-26): each finished audit, with its Preserve, comes to him by email; the review page
// shows the results, the Preserve and the designer's email as it will go, with three choices. The page's address is
// signed, so only that email opens it; choosing takes a press on the page (a POST), never a mere visit, so mail
// scanners that follow links change nothing.
export const REVIEW_TO = 'jeremy@preserve.studio';
const HOST = 'https://preserve-runner.jeremy-schwartz.workers.dev';
const VIEW = 'https://view.preserve.studio';
export const reviewToken = async (secret, id) => (await hmac(secret, `audit-review:${id}`)).slice(0, 40);
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LABEL = { intact: 'Still as built', small_changes: 'Small changes', redesigned: 'Redesigned', gone: 'Gone', unclear: 'Couldn’t compare' };

export async function sendAuditReviews(env, sql, f = fetch) {
  const rows = await sql`select * from audit_review_outbox()`;
  for (const row of rows) {
    try {
      const link = `${env.HOST_URL || HOST}/audit-review/${row.id}/${await reviewToken(env.EMAIL_LINK_SECRET, row.id)}`;
      const c = row.counts || {};
      const sum = Object.keys(LABEL).filter((k) => c[k]).map((k) => `${c[k]} ${LABEL[k].toLowerCase()}`).join(', ') || 'no projects found';
      const pres = !row.preserve_copy ? 'No Preserve (no Squarespace site still as built).'
        : row.preserve_status === 'review' && !row.preserve_held ? `Preserve of ${siteOf(row.preserve_title, row.preserve_url)}: ready to accept by our checks.`
        : `Preserve of ${siteOf(row.preserve_title, row.preserve_url)}: ${row.preserve_held ? 'held for our team' : row.preserve_status}, so it won’t be in the email unless that changes.`;
      const m = emailPage({ preview: sum, hi: `Audit for ${hostOf(row.portfolio)} (${row.email})`, blocks: [sum, pres], button: 'Check and send', link, signoff: [] });
      const r = await f('https://api.resend.com/emails', {
        method: 'POST', signal: AbortSignal.timeout(10000),
        headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json', 'idempotency-key': `audit-review-${row.id}` },
        body: JSON.stringify({ from: env.EMAIL_FROM || FROM, to: [env.AUDIT_REVIEW_TO || REVIEW_TO], subject: `Audit to check: ${hostOf(row.portfolio)}`, text: m.text, html: m.html }),
      });
      if (!r.ok) throw new Error(`${r.status} ${(await r.text()).slice(0, 200)}`);
      await sql`select mark_audit_review_emailed(${row.id})`;
    } catch (e) { console.error('audit review email not sent:', row.id, e.message); }
  }
  return rows.length;
}

const PAGE_HEAD = '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Check audit</title><style>body{font:15px/1.45 -apple-system,BlinkMacSystemFont,Segoe UI,Helvetica,Arial,sans-serif;max-width:960px;margin:24px auto;padding:0 16px;color:#1d1d1b}.p{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:6px 0 18px}.p img{width:100%;border:1px solid #0002}.tag{font-weight:600}.bar{position:sticky;top:0;background:#fff;padding:12px 0;border-bottom:1px solid #0002;display:flex;gap:8px;flex-wrap:wrap}button{font:inherit;padding:10px 16px;border-radius:8px;border:1px solid #1d1d1b;background:#fff;cursor:pointer}button.go{background:#1d1d1b;color:#fff}pre{white-space:pre-wrap;background:#f6f5f2;padding:16px;border-radius:8px}</style>';

// GET /audit-review/<id>/<token>: the page. POST with outcome=approved|no_preserve|held: the choice.
export async function auditReview(req, env, { sql }) {
  const m = /^\/audit-review\/([0-9a-f-]{36})\/([0-9a-f]{40})$/.exec(new URL(req.url).pathname);
  const html = (body, status = 200) => new Response(PAGE_HEAD + body, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex', 'referrer-policy': 'no-referrer' } });
  if (!m || !env.EMAIL_LINK_SECRET || m[2] !== await reviewToken(env.EMAIL_LINK_SECRET, m[1])) return html('<p>This link isn’t valid.</p>', 404);
  if (req.method === 'POST') {
    const outcome = String((await req.formData()).get('outcome') || '');
    try {
      const [r] = await sql`select review_portfolio_audit(${m[1]}, ${outcome}) as state`;
      return html(`<p>${r.state === 'ready' ? (outcome === 'no_preserve' ? 'Sending without the Preserve' : 'Sending') + ' within a minute.' : 'Done: this one won’t be sent.'}</p>`);
    } catch (e) { return html(`<p>Couldn’t save that (${esc(e.message)}).</p>`, 400); }
  }
  const [{ a } = {}] = await sql`select audit_for_review(${m[1]}) as a`;
  if (!a) return html('<p>Not found.</p>', 404);
  const p = a.preserve;
  const ready = p && p.status === 'review' && !p.held;
  const preview = auditEmail({ ...a, other_platform: (a.projects || []).filter((x) => ['intact', 'small_changes'].includes(x.category) && x.platform && !['Squarespace', 'other'].includes(x.platform)).length,
    preserve_copy: ready ? p.id : null, preserve_title: p?.title, preserve_url: p?.url }, { preserveLink: ready ? `${APP}/?ready=…` : null });
  const pic = (f) => (f ? `<img loading="lazy" src="${VIEW}/_p/audit/${esc(a.files)}/${esc(f)}">` : '<div>No picture</div>');
  const projects = (a.projects || []).map((x, i) => `<h3>${esc(x.client)} · <span class="tag">${esc(LABEL[x.category] || x.category)}</span>${i === a.preserveSite ? ' · the Preserve' : ''}</h3>
<p>${esc(x.reason)} <a href="${esc(x.liveUrl)}">live</a> · <a href="${esc(x.caseUrl)}">case study</a>${x.platform ? ` · ${esc(x.platform)}` : ''}</p><div class="p">${pic(x.launch?.file)}${pic(x.live)}</div>`).join('');
  const done = a.state !== 'review';
  return html(`<form method="post" class="bar">${done ? `<span>Already chosen: ${esc(a.outcome || a.state)}</span>` : `<button class="go" name="outcome" value="approved">Approve and send</button>${p ? '<button name="outcome" value="no_preserve">Send without the Preserve</button>' : ''}<button name="outcome" value="held">Don’t send</button>`}</form>
<h1>${esc(hostOf(a.portfolio))}</h1><p>For ${esc(a.email)} · AI cost $${esc(a.cost)}</p>
<h2>The Preserve</h2>${p ? `<p>${esc(siteOf(p.title, p.url))}: ${ready ? 'ready to accept by our checks' : p.held ? 'held for our team (not in the email)' : esc(p.status) + ' (not in the email)'}. <a href="${VIEW}/c/${esc(p.id)}/?review" target="_blank">Open it</a></p>` : '<p>None: no Squarespace site still as built.</p>'}
<h2>The email</h2><pre><b>${esc(preview.subject)}</b>\n\n${esc(preview.text)}</pre>
<h2>Results</h2>${projects}`);
}
