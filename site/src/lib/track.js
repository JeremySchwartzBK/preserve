// Where visitors come from, for marketing's numbers (platform/schema-tracking.sql). One first-party cookie, pv_src, on
// .preserve.studio so the app can read it: a random visitor id, the FIRST landing (source, partner code, referring
// site, page, time), never replaced, and each partner landing after it, in order (partner credit runs in 60-day
// windows). No third-party or advertising cookies. Each visit's first page tells /api/t about the landing; its answer
// says whether the cookie may be kept here (not where consent is needed first). Without the cookie, the record goes
// along in the start link instead (startLink below), so a person who starts a Preserve is still counted.
const COOKIE = 'pv_src';
const SENT = 'pv_sent';
const MAX_PARTNERS = 10;
const enc = (o) => btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const dec = (s) => { try { return JSON.parse(decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/'))))); } catch { return null; } };
const read = () => { const m = document.cookie.match(/(?:^|;\s*)pv_src=([^;]+)/); const o = m ? dec(decodeURIComponent(m[1])) : null; return o && typeof o === 'object' ? o : null; };
const ours = () => /(^|\.)preserve\.studio$/.test(location.hostname);
const write = (o) => {
  // 400 days, the longest a browser keeps a cookie. Only on preserve.studio itself, so preview addresses keep none.
  if (!ours()) return;
  document.cookie = `${COOKIE}=${encodeURIComponent(enc(o))}; Domain=.preserve.studio; Path=/; Max-Age=${400 * 86400}; SameSite=Lax; Secure`;
};
const newId = () => { const a = new Uint8Array(12); crypto.getRandomValues(a); return 'v' + [...a].map((b) => b.toString(36).padStart(2, '0')).join('').slice(0, 21); };
const code = (s) => { const c = String(s || '').toLowerCase(); return /^[a-z0-9][a-z0-9_-]{0,39}$/.test(c) ? c : ''; };

let rec = null;   // what this page knows: the cookie's record, or this visit's own when there's no cookie
function landing() {
  const q = new URLSearchParams(location.search);
  let h = '';
  try { h = document.referrer ? new URL(document.referrer).hostname.replace(/^www\./, '') : ''; } catch {}
  if (/(^|\.)preserve\.studio$/.test(h)) h = '';
  const f = { s: q.get('utm_source') || '', r: code(q.get('ref') || q.get('via')), h, p: location.pathname.slice(0, 200), c: q.get('utm_campaign') || '', t: Date.now() };
  for (const k of Object.keys(f)) if (f[k] === '') delete f[k];
  return f;
}
export function start() {
  const here = landing();
  const had = read();
  rec = had || { v: newId(), f: here, p: [] };
  if (!Array.isArray(rec.p)) rec.p = [];
  if (here.r) {
    const last = rec.p.at(-1);
    if (!(last && last[0] === here.r && Date.now() - last[1] < 30 * 60e3)) rec.p = [...rec.p, [here.r, here.t]].slice(-MAX_PARTNERS);
  }
  if (had) write(rec);
  // The landing, once per visit (and again when a partner link brings them back mid-visit).
  let sent = false; try { sent = sessionStorage.getItem(SENT) === '1'; } catch {}
  if (sent && !here.r) return;
  try { sessionStorage.setItem(SENT, '1'); } catch {}
  fetch('/api/t', { method: 'POST', headers: { 'content-type': 'application/json' }, keepalive: true, body: JSON.stringify({ step: 'landing', src: { v: rec.v, f: here }, page: location.pathname }) })
    .then((r) => r.json()).then((j) => { if (j.store) write(rec); }).catch(() => {});
}
// An address typed into the website's field: a step in the funnel.
export function enteredUrl() {
  if (!rec) return;
  try { navigator.sendBeacon('/api/t', new Blob([JSON.stringify({ step: 'enter_url', src: { v: rec.v, f: rec.f }, page: location.pathname })], { type: 'text/plain' })); } catch {}
}
// The app reads the cookie itself; without one, the record rides along in the start link.
export function startParam() { return rec && !read() ? `&src=${enc(rec)}` : ''; }
