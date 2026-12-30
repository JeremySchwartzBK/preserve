// End-to-end test of the serving Worker on Miniflare (local R2 + KV), with a real browser.
// Usage: node test-local.mjs [<copyFolder>] [<harnessDir>]
// With no folder it serves fixtures/copy, a two-layout page small enough to keep in the repo, so the test runs on every
// change (.github/workflows/test.yml); give it a real exported copy to try the Worker on one.
import fs from 'node:fs';
import path from 'node:path';
import { Miniflare } from 'miniflare';
import { bindingStore, uploadVersion, uploadPages, setCopy, setNames } from './copy-store.mjs';

const [dir = new URL('./fixtures/copy', import.meta.url).pathname, harness = new URL('../../harness', import.meta.url).pathname] = process.argv.slice(2);
const { launch, PROFILES, sleep } = await import(path.join(harness, 'lib.mjs'));
const mf = new Miniflare({ modules: true, scriptPath: new URL('./src/index.js', import.meta.url).pathname, r2Buckets: ['COPIES'], kvNamespaces: ['LOOKUP'], port: 8787, compatibilityDate: '2025-09-01' });
const base = (await mf.ready).origin;
const store = bindingStore({ bucket: await mf.getR2Bucket('COPIES'), kv: await mf.getKVNamespace('LOOKUP') });

const id = 'k7f2qx9m';
const up = await uploadVersion(store, { dir, id, version: 1 });
await setCopy(store, { id, version: 1, studio: 'acme', name: 'minaab' });
await setNames(store, { studio: 'acme', id, current: 'minaab' });
console.log('uploaded', up);

const results = [];
const ok = (name, cond, detail = '') => { results.push(cond); console.log(cond ? 'PASS' : 'FAIL', name, detail); };
const get = (p, h = {}) => fetch(base + p, { headers: h, redirect: 'manual' });

let r = await get(`/c/${id}`); ok('id without slash redirects', r.status === 301 && r.headers.get('location').endsWith(`/c/${id}/`));
r = await get(`/c/${id}/`, { 'user-agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)' });
const phoneHtml = await r.text(); ok('phone gets mobile layout', r.status === 200 && phoneHtml.includes("var m=true"), r.headers.get('vary'));
r = await get(`/c/${id}/`, { 'user-agent': 'Mozilla/5.0 (Macintosh)' }); ok('desktop gets desktop layout', (await r.text()).includes('var m=false'));
ok('noindex header', r.headers.get('x-robots-tag')?.includes('noindex'));
r = await get(`/acme/minaab/desktop`); ok('friendly name serves copy', r.status === 200);
r = await get(`/nope/minaab/`); ok('unknown name 404', r.status === 404);
r = await get(`/c/${id}/../../etc`); ok('no path tricks', r.status === 404 || r.status === 301);

// Browser: load by id and by friendly name, both layouts; every request must stay on our host and succeed.
const browser = await launch();
for (const [label, p] of [['id', `/c/${id}/`], ['name', `/acme/minaab/`], ['embed desktop', `/c/${id}/desktop`]]) {
  for (const prof of ['desktop', 'mobile']) {
    const ctx = await browser.newContext({ ...PROFILES[prof].context });
    const page = await ctx.newPage();
    const bad = [], outside = new Set(); let n = 0;
    page.on('response', (res) => { n++; if (res.status() >= 400) bad.push(res.status() + ' ' + res.url().slice(base.length, base.length + 80)); });
    page.on('request', (q) => { const u = new URL(q.url()); if (/^http/.test(u.protocol) && u.origin !== base) outside.add(u.host); });
    await page.goto(base + p, { waitUntil: 'load' });
    for (let i = 0; i < 20; i++) { await page.mouse.wheel(0, 800); await sleep(100); }
    await sleep(1000);
    const imgs = await page.evaluate(() => [...document.images].filter((i) => i.complete && i.naturalWidth === 0 && i.getBoundingClientRect().height > 20).length);
    ok(`browser ${label} ${prof}`, !bad.length && !outside.size && imgs === 0, `${n} requests, final ${page.url().slice(base.length)}, errors ${bad.slice(0, 3)}, outside ${[...outside]}, broken images ${imgs}`);
    await ctx.close();
  }
}
await browser.close();

// Rename: old name redirects to new; embeds by id are unaffected.
await setNames(store, { studio: 'acme', id, current: 'minaa-b', old: ['minaab'] });
await setCopy(store, { id, version: 1, studio: 'acme', name: 'minaa-b' });
r = await get(`/acme/minaab/mobile`); ok('old name redirects after rename', r.status === 301 && r.headers.get('location').endsWith('/acme/minaa-b/mobile'));
r = await get(`/c/${id}/desktop`); ok('id still works after rename', r.status === 200);

// New version: upload v2, flip the pointer.
await uploadVersion(store, { dir, id, version: 2 });
await setCopy(store, { id, version: 2, studio: 'acme', name: 'minaa-b' });
r = await get(`/c/${id}/desktop`); ok('serves new version after flip', r.status === 200);

// Pause and delete.
await setCopy(store, { id, version: 2, status: 'paused', studio: 'acme', name: 'minaa-b' });
r = await get(`/c/${id}/`); const t = await r.text(); ok('paused page', r.status === 200 && t.includes('paused'));
r = await get(`/c/${id}/a/x.webp`); ok('paused copy hides files', r.status === 404);
await setCopy(store, { id, version: 2, status: 'review', studio: 'acme', name: 'minaa-b' });
r = await get(`/c/${id}/desktop`); ok('copy in review hidden from visitors', r.status === 200 && (await r.text()).includes('paused'));
r = await get(`/c/${id}/desktop?review=1`); ok('copy in review shown in review frame', r.status === 200 && (await r.text()).includes('preserve-review'));
// Selecting what a Tour stop is about: the area script rides with the pin bridge; visitors never get it.
{ const rt = await (await get(`/c/${id}/desktop?review=1`)).text(); ok('review frame: area selection script', rt.includes('id="preserve-area"') && rt.includes('preserve-area-mode') && rt.includes('var __name='));
  const vis = await (await get(`/c/${id}/desktop`)).text(); ok('visitors: no area script', !vis.includes('preserve-area')); }
await setCopy(store, { id, version: 2, status: 'paused', studio: 'acme', name: 'minaa-b' });
await setCopy(store, { id, version: 2, status: 'deleted', studio: 'acme', name: 'minaa-b' });
r = await get(`/acme/minaa-b/`); ok('deleted copy is gone', r.status === 410);

// Video range requests (Safari).
await setCopy(store, { id, version: 2, studio: 'acme', name: 'minaa-b' });
const anyAsset = (await (await mf.getR2Bucket('COPIES')).list({ prefix: `copies/${id}/v2/a/` })).objects[0].key.split('/v2/')[1];
r = await get(`/c/${id}/${anyAsset}`, { range: 'bytes=0-99' }); ok('byte ranges', r.status === 206 && (await r.arrayBuffer()).byteLength === 100, anyAsset);
r = await get('/robots.txt'); ok('robots.txt', (await r.text()).includes('GPTBot'));

// Page layout (fmt 2): shared files, pages by path, the same files reused by the next version.
const id2 = 'p4g3s7x2', pages = [{ page_id: 'home', path: '', title: 'Home', dir }, { page_id: 'ab12', path: 'work/kosa', title: 'Kosa', dir }];
const up1 = await uploadPages(store, { id: id2, version: 1, pages });
await setCopy(store, { id: id2, version: 1, studio: 'acme', name: 'paged', fmt: 2, pages: { '': 'home', 'work/kosa': 'ab12' } });
await setNames(store, { studio: 'acme', id: id2, current: 'paged' });
const up2 = await uploadPages(store, { id: id2, version: 2, pages });
ok('next version reuses shared files', up2.files === 5 && up1.files > 5, `${up1.files} then ${up2.files} files`);
const keys = (await (await mf.getR2Bucket('COPIES')).list({ prefix: `copies/${id2}/` })).objects.map((o) => o.key);
ok('page layout in storage', keys.includes(`copies/${id2}/v1/p/ab12/mobile.html`) && keys.includes(`copies/${id2}/v2/manifest.json`) && !keys.some((k) => /\/v\d+\/a\//.test(k)));
r = await get(`/c/${id2}/`, { 'user-agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)' }); ok('page layout: entry page, phone', r.status === 200 && (await r.text()).includes('var m=true'));
r = await get(`/c/${id2}/work/kosa/desktop`); ok('page layout: second page, one layout', r.status === 200 && (await r.text()).includes('var m=false'));
r = await get(`/c/${id2}/work/kosa`); ok('page layout: page without slash redirects', r.status === 301 && r.headers.get('location').endsWith(`/c/${id2}/work/kosa/`));
r = await get(`/acme/paged/work/kosa/`); ok('page layout: by friendly name', r.status === 200);
r = await get(`/c/${id2}/work/nope/`); ok('page layout: unknown page 404', r.status === 404);
const shared = keys.find((k) => k.startsWith(`copies/${id2}/a/`)).split('/a/')[1];
r = await get(`/c/${id2}/work/kosa/a/${shared}`); ok('page layout: shared file from a nested page', r.status === 200 && r.headers.get('cache-control').includes('immutable'));
r = await get(`/c/${id2}/v1/p/ab12/desktop.html`); ok('page layout: storage paths not reachable', r.status === 404);
r = await get(`/c/${id2}/../../captures/x/index.json`); ok('captures never served', r.status === 404 || r.status === 301);
await store.kvPut(`tour:${id2}`, { site: id2, spots: [{ id: 's1', sel: 'body', x: 0.5, y: 0.5, title: 'Home stop', body: '', page: 'home' }, { id: 's2', sel: 'body', x: 0.5, y: 0.5, title: 'Kosa stop', body: '', page: 'ab12' }], credits: [{ role: 'Design', name: 'Studio' }] });
r = await get(`/c/${id2}/work/kosa/desktop`); const tt = await r.text(); ok('page layout: one Tour across the pages, knowing which page this is', tt.includes('Kosa stop') && tt.includes('Home stop') && tt.includes('"here":"ab12"') && tt.includes('Studio'));
// In review, the review frame draws its own pins (no visitor Tour); "View full size" (&visitor) shows the page as
// visitors will see it once Live, Tour & Talent included, still only on the owner's link and never cached.
await setCopy(store, { id: id2, version: 2, status: 'review', studio: 'acme', name: 'paged', fmt: 2, pages: { '': 'home', 'work/kosa': 'ab12' } });
r = await get(`/c/${id2}/work/kosa/desktop?review=1`); let rv = await r.text(); ok('review frame: pin bridge, no visitor Tour', rv.includes('preserve-review') && !rv.includes('preserve-tour-data'));
r = await get(`/c/${id2}/work/kosa/desktop?review=1&visitor`); rv = await r.text();
ok('review full size: visitor Tour, no pin bridge, not cached', r.status === 200 && rv.includes('preserve-tour-data') && rv.includes('Kosa stop') && !rv.includes('id="preserve-review"') && r.headers.get('cache-control') === 'no-store');
ok('review full size: takes brand picks to try from the review panel', rv.includes('id="preserve-brand-preview"'));
r = await get(`/c/${id2}/work/kosa/desktop?review=1`); ok('review frame: no brand preview script', !(await r.text()).includes('preserve-brand-preview'));
r = await get(`/c/${id2}/work/kosa/desktop?visitor`); ok('review full size needs the review link', (await r.text()).includes('paused'));
await setCopy(store, { id: id2, version: 2, studio: 'acme', name: 'paged', fmt: 2, pages: { '': 'home', 'work/kosa': 'ab12' } });
await store.put('platform/tour.js', fs.readFileSync(new URL('../tour/tour.js', import.meta.url)), 'text/javascript');
for (const f of ['inter', 'newsreader']) await store.put(`platform/fonts/${f}.woff2`, fs.readFileSync(new URL(`../fonts/${f}.woff2`, import.meta.url)), 'font/woff2');
r = await get('/_p/fonts/inter.woff2'); ok('our fonts are served', r.status === 200 && r.headers.get('content-type') === 'font/woff2');
r = await get('/_p/fonts/other.woff2'); ok('only our two fonts', r.status === 404);
r = await get('/_p/lightbox.js'); ok('lightbox script missing: 404', r.status === 404);
await store.put('platform/lightbox.js', fs.readFileSync(new URL('../lightbox/lightbox.js', import.meta.url)), 'text/javascript');
r = await get('/_p/lightbox.js'); ok('lightbox script served to any site', r.status === 200 && /javascript/.test(r.headers.get('content-type')) && (await r.text()).includes('PreserveLightbox'));

// Adobe Fonts connection: the studio's kit loads last, from Adobe, and the page's rules let it in only then.
await store.kvPut(`adobe:${id}`, { kit: 'abc1def', names: { 'gilmer-un3uon': 'gilmer-un3uon-1' } });
r = await get(`/c/${id}/desktop`); let page = await r.text();
ok('the page\'s font rules name the kit\'s font first, its own second', /font-family:\s*"?gilmer-un3uon-1"?,\s*"?gilmer-un3uon"?/.test(page) && !/font-family:\s*"?gilmer-un3uon"?\s*[;}]/.test(page));
ok('adobe kit loads on the page', page.includes('<link rel="stylesheet" href="https://use.typekit.net/abc1def.css">') && page.indexOf('use.typekit.net') > page.lastIndexOf('<style id="preserve-fonts"') && page.indexOf('use.typekit.net') < page.lastIndexOf('</body>'));
ok('adobe kit allowed by the page rules', /style-src [^;]*https:\/\/use\.typekit\.net/.test(r.headers.get('content-security-policy')) && /font-src [^;]*https:\/\/use\.typekit\.net/.test(r.headers.get('content-security-policy')));
await store.kvPut(`adobe:${id}`, { kit: 'x"><script>' });
r = await get(`/c/${id}/desktop`); page = await r.text();
ok('a malformed kit id is ignored', !page.includes('typekit') && !r.headers.get('content-security-policy').includes('typekit') && !page.includes('gilmer-un3uon-1'));
await store.kvDel(`adobe:${id}`);
r = await get(`/c/${id}/desktop`); ok('no kit, no Adobe in the page rules', !r.headers.get('content-security-policy').includes('typekit'));
// The studio's brand (schema-brand.sql): one record for the studio, read on every visit; bad values are ignored.
await store.kvPut('brand:acme', { panel: '#fff8f0', ink: '#2b2118', accent: '#e8622c', onAccent: '#ffffff', shape: 'square' });
page = await (await get(`/c/${id}/desktop`)).text();
ok('the studio brand styles our pieces', page.includes('<style id="preserve-brand">') && page.includes('.pt-pill{background:#e8622c;color:#ffffff;border-radius:0}') && page.includes('.preserve-note{background:#e8622c!important'));
await store.kvPut('brand:acme', { panel: 'red;}body{display:none', ink: '#2b2118', accent: '#e8622c', onAccent: '#ffffff', shape: 'square' });
page = await (await get(`/c/${id}/desktop`)).text(); ok('a malformed brand is ignored', !page.includes('preserve-brand'));
// Brand fonts: files we serve for the heading and body, an Adobe font from the studio's kit, bad values left out.
await store.put('platform/bf/0123456789ab.woff2', fs.readFileSync(new URL('../fonts/inter.woff2', import.meta.url)), 'font/woff2');
await store.kvPut('brand:acme', { panel: '#fff8f0', ink: '#2b2118', accent: '#e8622c', onAccent: '#ffffff', shape: 'pill',
  fonts: { heading: { family: 'Preserve Brand Heading', faces: [{ file: '0123456789ab.woff2', weight: '400', style: 'normal' }, { file: '../x.woff2', weight: '700', style: 'normal' }] }, body: { family: 'proxima-nova-1', faces: [] }, kit: 'abc1234' } });
r = await get(`/c/${id}/desktop`); page = await r.text();
ok('brand heading font served by us', page.includes('@font-face{font-family:"Preserve Brand Heading";src:url(/_p/bf/0123456789ab.woff2) format("woff2");font-weight:400') && page.includes('.pt-title,.pt-credits dd{font-family:"Preserve Brand Heading","Preserve Newsreader"') && !page.includes('../x.woff2'));
ok('brand body font from the studio\'s Adobe kit', page.includes('font-family:"proxima-nova-1","Preserve Inter"') && page.includes('https://use.typekit.net/abc1234.css') && /font-src [^;]*use\.typekit\.net/.test(r.headers.get('content-security-policy')));
r = await get('/_p/bf/0123456789ab.woff2');
ok('brand font file served, kept for good', r.status === 200 && r.headers.get('content-type') === 'font/woff2' && /immutable/.test(r.headers.get('cache-control')));
ok('only brand font files by their name', (await get('/_p/bf/..%2Fplatform%2Ftour.js')).status !== 200 && (await get('/_p/bf/zzz.woff2')).status !== 200);
await store.kvPut('brand:acme', { panel: '#fff8f0', ink: '#2b2118', accent: '#e8622c', onAccent: '#ffffff', shape: 'pill', fonts: { heading: { family: 'x";}body{display:none' }, kit: 'x"><b>' } });
page = await (await get(`/c/${id}/desktop`)).text(); ok('malformed brand fonts are left out', page.includes('preserve-brand') && !page.includes('display:none') && !page.includes('typekit'));
await store.kvPut('brand:acme', { panel: '#fff8f0', ink: '#2b2118', accent: '#e8622c', onAccent: '#ffffff', shape: 'pill', icon: '0123456789ab.svg', iconSrc: 'https://acme.com/favicon.svg' });
page = await (await get(`/c/${id}/desktop`)).text(); ok('brand icon on the Tour pill', page.includes('.pt-pill i{width:22px;height:22px;background:#fff url(/_p/bi/0123456789ab.svg)'));
await store.put('platform/bi/0123456789ab.svg', '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>', 'image/svg+xml');
r = await get('/_p/bi/0123456789ab.svg');
ok('brand icon served, kept for good, its scripts sandboxed', r.status === 200 && r.headers.get('content-type') === 'image/svg+xml' && /sandbox/.test(r.headers.get('content-security-policy')) && /immutable/.test(r.headers.get('cache-control')));
ok('only brand icons by their name', (await get('/_p/bi/..%2Fplatform%2Ftour.js')).status !== 200 && (await get('/_p/bi/zzz.png')).status !== 200);
await store.put('audits/0b0e3a52-6c1d-4b8e-9a51-2f1f0c6d7e88/live-3.jpg', Buffer.from([0xff, 0xd8, 0xff]), 'image/jpeg');
r = await get('/_p/audit/0b0e3a52-6c1d-4b8e-9a51-2f1f0c6d7e88/live-3.jpg');
ok('audit picture served for its report, never indexed', r.status === 200 && r.headers.get('content-type') === 'image/jpeg' && /noindex/.test(r.headers.get('x-robots-tag') || ''));
ok('only audit pictures by their name', (await get('/_p/audit/0b0e3a52-6c1d-4b8e-9a51-2f1f0c6d7e88/..%2F..%2Fplatform%2Ftour.js')).status !== 200 && (await get('/_p/audit/x/live-3.jpg')).status !== 200);
await store.kvPut('brand:acme', { panel: '#fff8f0', ink: '#2b2118', accent: '#e8622c', onAccent: '#ffffff', shape: 'pill', icon: 'x);}body{display:none' });
page = await (await get(`/c/${id}/desktop`)).text(); ok('a malformed brand icon is left out', page.includes('preserve-brand') && !page.includes('/_p/bi/') && !page.includes('display:none'));
await store.kvDel('brand:acme');
page = await (await get(`/c/${id}/desktop`)).text(); ok('no brand, no brand styles', !page.includes('preserve-brand'));
// The "Your site" / "Preserve" pictures beside a suspected issue: only on the owner's review link (no REVIEW_SECRET
// here, so any ?review= counts), never to visitors, and only names the runner makes.
await store.put(`copies/${id2}/v2/p/home/findings/0-site.webp`, Buffer.from('RIFFxxxxWEBP'), 'image/webp');
r = await get(`/c/${id2}/findings/v2/0-site.webp?review=1`); ok('finding picture on the review link', r.status === 200 && r.headers.get('content-type') === 'image/webp');
r = await get(`/c/${id2}/findings/v2/0-site.webp`); ok('finding picture not for visitors', r.status === 404);
r = await get(`/c/${id2}/findings/v2/0-other.webp?review=1`); ok('finding picture: only site and preserve', r.status !== 200 || !(r.headers.get('content-type') || '').includes('webp'));
const browser2 = await launch();
for (const prof of ['desktop', 'mobile']) {
  const ctx = await browser2.newContext({ ...PROFILES[prof].context });
  const page = await ctx.newPage();
  const bad = [];
  page.on('response', (res) => { if (res.status() >= 400) bad.push(res.status() + ' ' + res.url().slice(base.length, base.length + 80)); });
  await page.goto(`${base}/acme/paged/work/kosa/`, { waitUntil: 'load' });
  await sleep(1500);
  const imgs = await page.evaluate(() => [...document.images].filter((i) => i.complete && i.naturalWidth === 0 && i.getBoundingClientRect().height > 20).length);
  ok(`page layout: browser nested page ${prof}`, !bad.length && imgs === 0, `errors ${bad.slice(0, 3)}, broken images ${imgs}, final ${page.url().slice(base.length)}`);
  await ctx.close();
}
// Links between pages (link-pages.mjs marks them): a click keeps the layout the visitor is on and the address's ?…
// part, so the owner's review link still opens the next page. A one-page Preserve doesn't get the script.
{
  const os = await import('node:os');
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-home-'));
  fs.cpSync(dir, home, { recursive: true });
  // An empty replica note the viewer fills in with today's (currentReplica), as on every real page.
  const link = '<script id="preserve-replica"></script><a id="pv-link" href="work/kosa/" data-pv-internal style="position:fixed;top:0;left:0;z-index:2147483647;background:#fff;padding:20px;font-size:20px">Kosa</a>'
    + '<a id="pv-gone" href="gone/" data-pv-internal style="position:fixed;top:0;left:200px;z-index:2147483647;background:#fff;padding:20px;font-size:20px">Gone</a>';
  for (const f of ['desktop.html', 'mobile.html']) { const f2 = path.join(home, f); const t = fs.readFileSync(f2, 'utf8'); const at = t.lastIndexOf('</body>'); fs.writeFileSync(f2, at >= 0 ? t.slice(0, at) + link + t.slice(at) : t + link); }
  const pp = { '': 'home', 'work/kosa': 'ab12' };
  await uploadPages(store, { id: id2, version: 3, pages: [{ page_id: 'home', path: '', title: 'Home', dir: home }, { page_id: 'ab12', path: 'work/kosa', title: 'Kosa', dir }] });
  await setCopy(store, { id: id2, version: 3, studio: 'acme', name: 'paged', fmt: 2, pages: pp });
  r = await get(`/c/${id}/desktop`); ok('page links: not on a one-page Preserve', !(await r.text()).includes('preserve-page-links'));
  const follow = async (prof, from) => {
    const ctx = await browser2.newContext({ ...PROFILES[prof].context });
    const page = await ctx.newPage();
    await page.goto(`${base}${from}`, { waitUntil: 'load' });
    await sleep(800);
    await Promise.all([page.waitForURL((u) => u.pathname.includes('/work/kosa/'), { timeout: 15000 }).catch(() => {}), page.click('#pv-link', { force: true })]);
    await sleep(500);
    const out = { url: page.url().slice(base.length), html: await page.content() };
    await ctx.close();
    return out;
  };
  let f = await follow('mobile', `/c/${id2}/mobile`);
  ok('page links: phone layout goes on to the next page\'s phone layout', f.url === `/c/${id2}/work/kosa/mobile`, f.url);
  f = await follow('desktop', `/acme/paged/`);
  ok('page links: a shared link goes on to the next page', f.url === `/acme/paged/work/kosa/`, f.url);
  await setCopy(store, { id: id2, version: 3, status: 'review', studio: 'acme', name: 'paged', fmt: 2, pages: pp });
  f = await follow('desktop', `/c/${id2}/desktop?review=1`);
  ok('page links: the owner\'s review link carries over', f.url === `/c/${id2}/work/kosa/desktop?review=1` && f.html.includes('preserve-review') && !f.html.includes('paused'), f.url);
  await setCopy(store, { id: id2, version: 3, studio: 'acme', name: 'paged', fmt: 2, pages: pp });
  // A page the owner left out before Accept isn't served: its links answer like any other link (the snapshot note).
  { const ctx = await browser2.newContext({ ...PROFILES.desktop.context }); const page = await ctx.newPage();
    await page.goto(`${base}/acme/paged/`, { waitUntil: 'load' }); await sleep(800);
    await page.click('#pv-gone', { force: true }); await sleep(1200);
    ok('page links: a left-out page\'s link stays put', page.url() === `${base}/acme/paged/`, page.url());
    await ctx.close(); }
  // One Tour across pages: Next names the next page and goes there, opening its stop; the last stop leads to the Team.
  { const ctx = await browser2.newContext({ ...PROFILES.desktop.context }); const page = await ctx.newPage();
    await page.goto(`${base}/acme/paged/`, { waitUntil: 'load' }); await sleep(1000);
    await page.click('.pt-pill'); await sleep(400);
    await page.getByText('Start tour').click(); await sleep(900);
    const next = await page.locator('.pt-card .pt-next').textContent();
    ok('tour across pages: Next names the page it goes to', next === 'Next: Kosa page \u2192', next);
    await page.locator('.pt-card .pt-next').click(); await page.waitForURL((u) => u.pathname.endsWith('/work/kosa/'), { timeout: 15000 }).catch(() => {}); await sleep(2000);
    const card = await page.locator('.pt-card').textContent().catch(() => '');
    ok('tour across pages: the next page opens on its stop', page.url() === `${base}/acme/paged/work/kosa/` && card.includes('Kosa stop') && !card.includes(' of 2') && (await page.locator('.pt-card .pt-title .pt-num').textContent()) === '2', page.url() + ' ' + card);
    // The last stop leads on to the Team where it is (Jeremy, 2026-12-29: "See the Team", not "Back to home").
    await page.getByText('See the Team').click(); await sleep(800);
    ok('tour across pages: it ends on the Team, on the page it is on', page.url() === `${base}/acme/paged/work/kosa/` && (await page.locator('.pt-panel').textContent().catch(() => '')).includes('Studio'), page.url());
    await ctx.close(); }
  fs.rmSync(home, { recursive: true, force: true });
}
await browser2.close();

await mf.dispose();
console.log(results.filter(Boolean).length, 'of', results.length, 'passed');
process.exit(results.every(Boolean) ? 0 : 1);
