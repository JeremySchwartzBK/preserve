// The site's other pages, for the page picker on "Create Preserve" (inner pages, Jeremy 2026-12-07: "start with the
// sitemap"). Read from the site's own sitemap (Squarespace always publishes /sitemap.xml); pages in the site's menu are
// marked so the picker can list them first. Hidden pages that aren't in the sitemap wait for user feedback.
import { OK_URL, LOCAL, ORIGINS } from './page-check.js';

// The same page addresses copy_page and the viewer accept (schema-pages-captures.sql): lowercase words and hyphens,
// and not a first word the viewer uses for its own routes.
const PATH = /^[a-z0-9-]+(\/[a-z0-9-]+)*$/;
const RESERVED = new Set(['a', 'desktop', 'mobile', '_p', 'c']);
const MAX_PAGES = 2000, MAX_BYTES = 8e6, MAX_SITEMAPS = 6;
// Many Squarespace sites answer 406 to a sitemap request that accepts only application/xml (their sitemap is served as
// text/xml), so the picker never showed for them (oak3search, 2026-12-09). Ask the way a browser does.
const XML = 'application/xml,text/xml;q=0.9,*/*;q=0.8', HTML = 'text/html,application/xhtml+xml,*/*;q=0.8';
const host = (u) => u.hostname.replace(/^www\./, '').toLowerCase();
export const pathOf = (u) => decodeURIComponent(u.pathname).replace(/^\/+|\/+$/g, '');
export const usablePath = (p) => PATH.test(p) && !RESERVED.has(p.split('/')[0]);
const nameOf = (p) => { const w = p.split('/').pop().replace(/-/g, ' '); return w.charAt(0).toUpperCase() + w.slice(1); };
const unescape = (s) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'");
export const locs = (xml) => [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map((m) => unescape(m[1]));

// Links in the home page's header (its menu), as paths on the same site.
export function menuPaths(home, html) {
  const out = new Set();
  for (const [h] of html.matchAll(/<header\b[\s\S]*?<\/header>/gi)) {
    for (const m of h.matchAll(/\shref=["']([^"'#]+)["']/gi)) {
      try { const u = new URL(unescape(m[1]), home); if (host(u) === host(home)) out.add(pathOf(u)); } catch {}
    }
  }
  return out;
}

// The pages a person can pick: same site, not the page itself, addresses we can serve. Menu pages first, then the rest
// in sitemap order. group: the first word of a deeper address (shop/…, blog/…), so long lists can fold.
export function sitePagesFrom(homeUrl, urls, menu = new Set()) {
  const home = new URL(homeUrl), seen = new Set([pathOf(home)]), pages = [];
  let skipped = 0;
  for (const raw of urls) {
    let u; try { u = new URL(raw); } catch { continue; }
    if (host(u) !== host(home) || !/^https?:$/.test(u.protocol)) continue;
    const p = pathOf(u);
    if (seen.has(p)) continue;
    seen.add(p);
    if (!usablePath(p)) { skipped++; continue; }
    pages.push({ url: `${home.origin}/${p}`, path: p, name: nameOf(p), menu: menu.has(p), ...(p.includes('/') ? { group: p.split('/')[0] } : {}) });
  }
  pages.sort((a, b) => b.menu - a.menu);
  return { pages: pages.slice(0, MAX_PAGES), total: pages.length, skipped };
}

// GET /site-pages?url=<the page being preserved>, signed in like /page-check. Answers { pages, total, skipped }, or
// { pages: [] } when there is no sitemap or it can't be read in time (the picker then just isn't offered).
export async function sitePages(req, { signedIn, fetch: f = fetch, timeoutMs = 8000 }) {
  const origin = req.headers.get('origin') || '';
  const cors = ORIGINS.includes(origin) ? { 'access-control-allow-origin': origin, 'access-control-allow-headers': 'authorization', vary: 'origin' } : {};
  const answer = (body, status = 200) => Response.json(body, { status, headers: { ...cors, 'cache-control': 'no-store' } });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  const url = new URL(req.url).searchParams.get('url') || '';
  if (url.length > 2000 || !OK_URL.test(url) || LOCAL.test(url)) return answer({ error: 'bad-url' }, 400);
  const who = await signedIn((req.headers.get('authorization') || '').replace(/^Bearer(\s+|$)/i, '')).catch(() => null);
  if (!who) return answer({ error: 'not-signed-in' }, 401);
  const get = async (u, accept) => {
    const r = await f(u, { redirect: 'follow', signal: AbortSignal.timeout(timeoutMs), headers: { 'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0 Safari/537.36', accept } });
    return r.ok ? (await r.text()).slice(0, MAX_BYTES) : '';
  };
  try {
    const home = new URL(url);
    const [xml, html] = await Promise.all([get(`${home.origin}/sitemap.xml`, XML), get(url, HTML).catch(() => '')]);
    let urls = locs(xml);
    // A sitemap index lists more sitemaps: read the first few.
    if (/<sitemapindex/i.test(xml)) {
      const subs = (await Promise.all(urls.slice(0, MAX_SITEMAPS).map((s) => get(s, XML).catch(() => '')))).map(locs);
      urls = subs.flat();
    }
    return answer(sitePagesFrom(url, urls, menuPaths(home, html)));
  } catch { return answer({ pages: [], total: 0, skipped: 0 }); }
}
