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

// The verdicts, in the order the table lists them (Jeremy, 2026-12-28: a table, not descriptions).
export const VERDICTS = [
  ['intact', 'Identical'],
  ['small_changes', 'Small differences'],
  ['redesigned', 'Major differences'],
  ['gone', 'Not live'],
  ['unclear', 'Couldn’t compare'],
];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
const NUM = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
const num = (n) => (n < 10 ? NUM[n] : String(n));
const headers = { 'content-type': 'text/html; charset=utf-8', 'x-robots-tag': 'noindex, nofollow, noarchive', 'cache-control': 'private, max-age=300', 'referrer-policy': 'no-referrer' };

export function page(r, { start = START_BUTTONS } = {}) {
  const projects = r.projects || [];
  const src = (f) => `${VIEW}/_p/audit/${esc(r.files)}/${esc(f)}`;
  const pic = (f, alt) => (f ? `<a href="${src(f)}" target="_blank" rel="noopener"><img loading="lazy" src="${src(f)}" alt="${esc(alt)}"></a>` : '<div class="nopic">—</div>');
  const order = Object.fromEntries(VERDICTS.map(([k], i) => [k, i]));
  const label = Object.fromEntries(VERDICTS);
  const all = projects.map((p, i) => [p, i]);
  const rows = all.filter(([p]) => p.category !== 'unclear').sort((a, b) => (order[a[0].category] ?? 9) - (order[b[0].category] ?? 9) || a[1] - b[1]).map(([p, i]) => {
    const ours = r.preserveSite != null && i === r.preserveSite;
    const canPreserve = !ours && ['intact', 'small_changes'].includes(p.category) && p.platform === 'Squarespace' && p.liveUrl;
    const action = ours ? `<a class="btn" href="${APP}/">Review your Preserve</a><span class="sub">We made this one for you.</span>`
      : canPreserve && (start === 'everyone' || (start === 'beta' && r.inBeta)) ? `<a class="btn" href="${APP}/?start=${esc(encodeURIComponent(p.liveUrl))}">Start a Preserve</a>` : '';
    const why = '';
    return `<tr><td class="site"><b>${esc(p.client || host(p.liveUrl) || 'Project')}</b>${p.liveUrl ? `<a href="${esc(p.liveUrl)}" rel="noopener nofollow">${esc(host(p.finalUrl || p.liveUrl))}</a>` : ''}</td>
<td class="pic">${pic(p.launch?.file, 'In your portfolio')}</td><td class="pic">${pic(p.live, 'Live today')}</td>
<td class="verdict"><span class="v v-${esc(p.category)}">${esc(label[p.category] || 'Couldn’t compare')}</span>${why}${action}</td></tr>`;
  }).join('\n');
  // The ones we couldn't compare sit apart, below, each with why (Jeremy, 2026-12-28).
  const unclear = all.filter(([p]) => p.category === 'unclear').map(([p]) => `<tr><td class="site"><b>${esc(p.client || host(p.liveUrl) || 'Project')}</b>${p.liveUrl ? `<a href="${esc(p.liveUrl)}" rel="noopener nofollow">${esc(host(p.finalUrl || p.liveUrl))}</a>` : ''}</td><td>${esc(p.reason)}</td></tr>`).join('\n');
  const counts = r.counts || {};
  const kept = (counts.intact || 0) + (counts.small_changes || 0);
  const judged = projects.length - (counts.unclear || 0);
  const lead = judged ? `${num(kept)[0].toUpperCase() + num(kept).slice(1)} of the ${num(judged)} client sites we could check still look like the screenshots of your work.` : 'We couldn’t check any of the client sites in your portfolio this time.';
  const checked = r.checked ? new Date(r.checked).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) : '';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>Your portfolio audit · Preserve</title><link rel="stylesheet" href="/site.css">
<style>table.audit{width:100%;border-collapse:collapse;margin-top:24px}.audit th{text-align:left;font-size:13px;font-weight:600;opacity:.65;padding:0 10px 8px;border-bottom:1px solid #0002}
.audit td{padding:14px 10px;border-bottom:1px solid #0001;vertical-align:middle}.audit .site b{display:block}.why td{font-size:15px}.why .site{width:32%}.audit .site a{font-size:14px;opacity:.75;overflow-wrap:anywhere}
.audit .pic{width:24%}.audit .pic img,.nopic{width:100%;aspect-ratio:16/10;object-fit:cover;object-position:top;border-radius:4px;background:#0000000d;display:block}.nopic{display:grid;place-items:center;opacity:.4}
.audit .verdict{width:22%}.v{display:inline-block;font-weight:600;font-size:14px;padding:3px 10px;border-radius:99px;white-space:nowrap}
.v-intact{background:#caecc8}.v-small_changes{background:#e3f1d9}.v-redesigned{background:#f9dca4}.v-gone{background:#f9bebe}.v-unclear{background:#e0e0e0}
.sub{display:block;font-size:13px;opacity:.7;margin-top:6px}.verdict .btn{display:inline-block;margin-top:8px;font-size:14px;padding:6px 12px}
@media (max-width:640px){.audit thead{display:none}.audit tr{display:grid;grid-template-columns:1fr 1fr;gap:8px 10px;padding:14px 0;border-bottom:1px solid #0001}
.audit td{padding:0;border:0;width:auto!important}.audit .site,.audit .verdict{grid-column:1/-1}.audit.why tr{grid-template-columns:1fr}}</style></head>
<body><main class="wrap" style="max-width:980px;padding:48px 20px">
<p class="fine">Portfolio audit · ${esc(host(r.portfolio))}${checked ? ` · checked ${esc(checked)}` : ''}</p>
<h1>${esc(lead)}</h1>
<table class="audit"><thead><tr><th>Site</th><th>In your portfolio</th><th>Live today</th><th>Verdict</th></tr></thead><tbody>
${rows}
</tbody></table>
${unclear ? `<h2 style="margin-top:48px">We couldn’t compare these (${all.length - all.filter(([p]) => p.category !== 'unclear').length})</h2><p>We’re not counting them either way.</p><table class="audit why"><thead><tr><th>Site</th><th>Why</th></tr></thead><tbody>
${unclear}
</tbody></table>` : ''}
${start !== 'off' && !(start === 'everyone' || r.inBeta) && kept ? `<p class="fine" style="margin-top:24px">Preserve is in private beta. ${r.preserveSite != null ? 'Accept the Preserve we made for you and you can preserve the others too.' : 'We’ll email you when you can preserve these.'}</p>` : ''}
<p class="fine" style="margin-top:32px">We compare each site’s first screen today with the picture in your portfolio, or with the Internet Archive’s copy from around launch. We only call a difference major when we’re sure. Tap a picture to see it larger. This page is private to whoever has the link and stops working 90 days after we sent it.</p>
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
