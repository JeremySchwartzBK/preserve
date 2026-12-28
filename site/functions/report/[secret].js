// A Portfolio Audit report (platform/schema-portfolio-audit.sql, portfolio_audit_report): the page the results email
// links to. The secret in the address is its only key; it shows nothing about who asked, is never indexed, and stops
// working after 90 days. Pictures come from the viewer (view.preserve.studio/_p/audit/...).
// WORDING IS A DRAFT until Jeremy approves it (thread "Build a free portfolio audit").
const SUPABASE_URL = 'https://uzgprpbhhrctklzumikn.supabase.co';
const SUPABASE_KEY = 'sb_publishable_jTU8T_Yd-vjaiZ9ysU94ww_2pJzFvCL';   // the public key, as in app/config.js
const VIEW = 'https://view.preserve.studio';
const APP = 'https://app.preserve.studio';
// Who gets a working "Start a Preserve" button beside each site we can preserve today: 'everyone', 'beta' (only
// people in the private beta, studio.beta_at set by accepting the audit Preserve) or 'off'. Everyone else sees the
// waitlist line. Jeremy is deciding (2026-12-28); 'beta' follows the 12-26 rule.
export const START_BUTTONS = 'beta';

export const GROUPS = [
  ['intact', 'Still as you built it', 'These still look like the screenshots of your work. Preserve one now and it stays exactly like this, whatever happens to the live site.'],
  ['small_changes', 'Small changes', 'Still your design, with edited text, a swapped picture or a new pop-up. A Preserve leaves pop-ups and cookie bars out.'],
  ['redesigned', 'Redesigned', 'These no longer look like the work in your portfolio.'],
  ['gone', 'Gone', 'Dead links, expired plans and parked domains.'],
  ['unclear', 'We couldn’t compare these', 'We couldn’t tell for sure, so we’re not counting them either way.'],
];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
const NUM = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
const num = (n) => (n < 10 ? NUM[n] : String(n));
const headers = { 'content-type': 'text/html; charset=utf-8', 'x-robots-tag': 'noindex, nofollow, noarchive', 'cache-control': 'private, max-age=300', 'referrer-policy': 'no-referrer' };

export function page(r, { start = START_BUTTONS } = {}) {
  const projects = r.projects || [];
  const files = r.files;
  const pic = (f, alt) => (f ? `<img loading="lazy" src="${VIEW}/_p/audit/${esc(files)}/${esc(f)}" alt="${esc(alt)}">` : '<div class="nopic">No picture</div>');
  const card = (p) => {
    const ours = r.preserveSite != null && projects.indexOf(p) === r.preserveSite;
    const canPreserve = !ours && ['intact', 'small_changes'].includes(p.category) && p.platform === 'Squarespace' && p.liveUrl;
    const notYet = ['intact', 'small_changes'].includes(p.category) && p.platform && p.platform !== 'Squarespace' && p.platform !== 'other';
    return `<article class="proj">
  <h3>${esc(p.client || host(p.liveUrl) || 'Project')}</h3>
  <p class="addr">${p.liveUrl ? `<a href="${esc(p.liveUrl)}" rel="noopener nofollow">${esc(host(p.finalUrl || p.liveUrl))}</a>` : ''}</p>
  <p>${esc(p.reason)}</p>
  ${p.launch || p.live ? `<div class="pair"><figure>${pic(p.launch?.file, 'At launch')}<figcaption>${p.launch?.source === 'archive' ? `At launch (Internet Archive, ${esc(p.launch.at || '')})` : 'In your portfolio'}</figcaption></figure><figure>${pic(p.live, 'Today')}<figcaption>Live today</figcaption></figure></div>` : ''}
  ${ours ? `<p><strong>We’ve already made a Preserve of this one for you.</strong></p><p><a class="btn" href="${APP}/">Review your Preserve</a></p>` : ''}
  ${canPreserve && (start === 'everyone' || (start === 'beta' && r.inBeta)) ? `<p><a class="btn" href="${APP}/?start=${esc(encodeURIComponent(p.liveUrl))}">Start a Preserve</a></p>`
    : canPreserve ? (r.preserveSite != null
    ? '<p class="fine">Accept the Preserve we made for you and you can preserve this one too.</p>'
    : '<p class="fine">Preserve is in private beta. We’ll email you when you can preserve this one.</p>') : ''}
  ${notYet ? `<p class="fine">Built on ${esc(p.platform)}. We’ll let you know when Preserve supports it.</p>` : ''}
</article>`;
  };
  const counts = r.counts || {};
  const kept = (counts.intact || 0) + (counts.small_changes || 0);
  const judged = projects.length - (counts.unclear || 0);
  const lead = judged ? `${num(kept)[0].toUpperCase() + num(kept).slice(1)} of the ${num(judged)} client sites we could check still look like the screenshots of your work.` : 'We couldn’t check any of the client sites in your portfolio this time.';
  const checked = r.checked ? new Date(r.checked).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) : '';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>Your portfolio audit · Preserve</title><link rel="stylesheet" href="/site.css">
<style>.proj{border-top:1px solid #0001;padding:24px 0}.proj h3{margin:0 0 4px}.addr{margin:0 0 8px;opacity:.7}.pair{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:12px 0}
.pair img,.nopic{width:100%;aspect-ratio:16/10;object-fit:cover;object-position:top;border-radius:6px;background:#0000000d;display:block}.nopic{display:grid;place-items:center;opacity:.5}
figure{margin:0}figcaption{font-size:14px;opacity:.7;margin-top:4px}@media (max-width:640px){.pair{grid-template-columns:1fr}}</style></head>
<body><main class="wrap" style="max-width:880px;padding:48px 20px">
<p class="fine">Portfolio audit · ${esc(host(r.portfolio))}${checked ? ` · checked ${esc(checked)}` : ''}</p>
<h1>${esc(lead)}</h1>
${GROUPS.map(([k, title, blurb]) => { const list = projects.filter((p) => p.category === k); return list.length ? `<section><h2>${esc(title)} (${list.length})</h2><p>${esc(blurb)}</p>${list.map(card).join('')}</section>` : ''; }).join('\n')}
<p class="fine" style="margin-top:40px">We compare each site’s first screen today with the picture in your portfolio, or with the Internet Archive’s copy from around launch. We only call a site redesigned when we’re sure. This page is private to whoever has the link and stops working 90 days after we sent it.</p>
</main></body></html>`;
}

export async function onRequestGet({ params }) {
  const s = String(params.secret || '');
  if (!/^[0-9a-f]{64}$/.test(s)) return new Response('Not found', { status: 404, headers });
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/portfolio_audit_report`, {
    method: 'POST', headers: { apikey: SUPABASE_KEY, authorization: `Bearer ${SUPABASE_KEY}`, 'content-type': 'application/json' }, body: JSON.stringify({ s }),
  }).catch(() => null);
  const data = r?.ok ? await r.json().catch(() => null) : null;
  if (!data) return new Response('<!doctype html><title>Report not found</title><p>This report isn’t available. Links stop working 90 days after we send them.</p>', { status: 404, headers });
  return new Response(page(data), { headers });
}
