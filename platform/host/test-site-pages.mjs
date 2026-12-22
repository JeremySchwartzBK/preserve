// The page picker's list of a site's other pages (src/site-pages.js). Run: node test-site-pages.mjs
import { sitePagesFrom, menuPaths, locs, sitePages } from './src/site-pages.js';

let fails = 0;
const ok = (name, cond, extra = '') => { if (!cond) fails++; console.log(cond ? 'PASS' : 'FAIL', name, extra); };
const home = 'https://www.fieldtheory.us/';
const xml = `<?xml version="1.0"?><urlset><url><loc>https://www.fieldtheory.us/</loc></url><url><loc>https://www.fieldtheory.us/about</loc></url>
  <url><loc>https://www.fieldtheory.us/field-theory/p/blue-tee</loc></url><url><loc>https://www.fieldtheory.us/Journal/Big-Day</loc></url>
  <url><loc>https://other.com/x</loc></url><url><loc>https://www.fieldtheory.us/camping</loc></url><url><loc>https://fieldtheory.us/about/</loc></url>
  <url><loc>https://www.fieldtheory.us/a</loc></url><url><loc>https://www.fieldtheory.us/caf%C3%A9</loc></url></urlset>`;
const html = '<header><a href="/camping">Camping</a><a href="https://www.fieldtheory.us/about">About</a><a href="https://instagram.com/x">IG</a></header><main><a href="/field-theory/p/blue-tee">x</a></main>';
const menu = menuPaths(new URL(home), html);
ok('menu: the header\'s links on this site', [...menu].sort().join(',') === 'about,camping');
const r = sitePagesFrom(home, locs(xml), menu);
ok('menu pages first, then sitemap order', r.pages.map((p) => p.path).join(',') === 'about,camping,field-theory/p/blue-tee', r.pages.map((p) => p.path).join(','));
ok('not the page itself, other sites or repeats', !r.pages.some((p) => p.path === '' || p.url.includes('other.com')) && r.pages.filter((p) => p.path === 'about').length === 1);
ok('addresses we can\'t serve are counted, not listed', r.skipped === 3, r.skipped);
ok('names and groups for long lists', r.pages[0].name === 'About' && r.pages[2].group === 'field-theory' && r.pages[2].name === 'Blue tee' && r.pages[0].menu && !r.pages[2].menu);

const req = (url, token = 'good') => new Request(`https://host/site-pages?url=${encodeURIComponent(url)}`, { headers: { origin: 'https://app.preserve.studio', authorization: `Bearer ${token}` } });
const signedIn = async (t) => (t === 'good' ? { id: 'u1' } : null);
const site = (map) => async (u) => (map[u] !== undefined ? new Response(map[u]) : new Response('', { status: 404 }));
{
  const idx = '<sitemapindex><sitemap><loc>https://www.fieldtheory.us/sitemap-1.xml</loc></sitemap></sitemapindex>';
  const res = await sitePages(req(home), { signedIn, fetch: site({ 'https://www.fieldtheory.us/sitemap.xml': idx, 'https://www.fieldtheory.us/sitemap-1.xml': xml, [home]: html }) });
  const j = await res.json();
  ok('reads a sitemap index', j.pages.length === 3 && j.total === 3 && res.headers.get('access-control-allow-origin') === 'https://app.preserve.studio');
}
{
  const res = await sitePages(req(home), { signedIn, fetch: site({}) });
  ok('no sitemap: an empty list', (await res.json()).pages.length === 0);
}
{
  // A site that answers 406 unless text/xml is accepted (oak3search and others, 2026-12-09).
  const picky = async (u, o) => (/text\/xml/.test(o?.headers?.accept || '') ? new Response(u.endsWith('sitemap.xml') ? xml : html) : new Response('', { status: 406 }));
  const j = await (await sitePages(req(home), { signedIn, fetch: picky })).json();
  ok('reads a sitemap served only as text/xml', j.pages.length === 3, j.pages.length);
}
ok('refuses without a sign-in', (await sitePages(req(home, 'bad'), { signedIn, fetch: site({}) })).status === 401);
ok('refuses a local address', (await sitePages(req('http://localhost/'), { signedIn, fetch: site({}) })).status === 400);
// A guest's request carries an empty "Bearer " header, which arrives trimmed to "Bearer": it must reach the guest
// path as no token, not as a bad sign-in (the picker was skipped for guests, 2026-12-22).
{
  const seen = [];
  const guestOk = async (t) => { seen.push(t); return t ? null : { id: null, guest: true }; };
  const r = new Request(`https://host/site-pages?url=${encodeURIComponent(home)}`, { headers: { origin: 'https://app.preserve.studio', authorization: 'Bearer ' } });
  const res = await sitePages(r, { signedIn: guestOk, fetch: site({}) });
  ok('an empty Bearer header counts as a guest', res.status !== 401 && seen[0] === '');
}
if (fails) { console.log(fails, 'failed'); process.exit(1); }
console.log('site pages: all pass');
