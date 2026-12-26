// Where this person came from, for marketing's numbers (platform/schema-tracking.sql). The website keeps a visitor's
// first landing and later partner landings in the pv_src cookie on .preserve.studio (site/src/lib/track.js), which
// this app can read. Where that cookie isn't kept (places that need consent first, or a preview address), the website
// passes the same record along in the start link (?src=), and a partner link straight to the app (?ref=) counts too.
// The database keeps a studio's first landing once and never overwrites it, so sending this more than once is fine.

const COOKIE = 'pv_src';
const KEEP = 'preserve.src';
const b64 = (s) => { try { return JSON.parse(decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/'))))); } catch { return null; } };
const fromCookie = () => {
  const m = document.cookie.match(/(?:^|;\s*)pv_src=([^;]+)/);
  return m ? b64(decodeURIComponent(m[1])) : null;
};
const ok = (o) => o && typeof o === 'object' && !Array.isArray(o);

// The record as the website shapes it: { v: visitor id, f: first landing, p: [[partner code, time], ...] }.
// Kept through sign-in in localStorage, since the sign-in email link can open in a new tab.
(() => {
  const q = new URLSearchParams(location.search);
  let o = null;
  if (q.get('src')) o = b64(q.get('src'));
  const ref = (q.get('ref') || q.get('via') || '').toLowerCase();
  if (!ok(o) && /^[a-z0-9][a-z0-9_-]{0,39}$/.test(ref)) o = { f: { r: ref, h: document.referrer ? new URL(document.referrer).hostname : '', p: '/app', t: Date.now() }, p: [] };
  if (ok(o)) { try { localStorage.setItem(KEEP, JSON.stringify({ o, t: Date.now() })); } catch {} }
  if (q.has('src') || q.has('ref') || q.has('via')) {
    q.delete('src'); q.delete('ref'); q.delete('via');
    history.replaceState(null, '', location.pathname + (q.toString() ? `?${q}` : '') + location.hash);
  }
})();

export function source() {
  const c = fromCookie();
  if (ok(c)) return c;
  try { const k = JSON.parse(localStorage.getItem(KEEP) || 'null'); if (k && Date.now() - k.t < 60 * 86400e3 && ok(k.o)) return k.o; } catch {}
  return null;
}
export const cookieName = COOKIE;
