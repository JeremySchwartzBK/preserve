// Adding pages during review (add-pages.mjs): the next version is the pages already in the Preserve, from storage,
// plus the new ones, linked to each other, with no shared file name meaning two different things.
// Run: node test-add-pages.mjs (needs harness/node_modules: cd ../harness && npm ci --ignore-scripts)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { assemblePages } from './add-pages.mjs';
import { uploadPages } from './worker/copy-store.mjs';

const results = [];
const ok = (name, cond, detail = '') => { results.push(cond); console.log(cond ? 'PASS' : 'FAIL', name, detail); };

// A storage stand-in, the same shape as copy-store.mjs's.
const objects = new Map();
const store = {
  put: async (k, body) => { objects.set(k, Buffer.from(body)); },
  get: async (k) => { if (!objects.has(k)) throw new Error(`no ${k}`); return objects.get(k); },
  list: async (prefix) => [...objects.keys()].filter((k) => k.startsWith(prefix)),
};
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'add-pages-'));
const page = (dir, html, files = {}) => {
  fs.mkdirSync(path.join(dir, 'a'), { recursive: true });
  for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(dir, `${l}.html`), html.replace('LAYOUT', l));
  for (const [f, body] of Object.entries(files)) fs.writeFileSync(path.join(dir, 'a', f), body);
};

// Version 1: the home page (already linking to About, which was chosen at the start) and About.
const id = 'k7f2qx9m';
page(path.join(tmp, 'v1home'), '<html><head><link rel="stylesheet" href="a/site.css"><title>Home</title></head><body LAYOUT><a href="about/" data-pv-internal>About</a> <a href="/services">Services</a> <a href="https://www.add-site.com/work?x=1#top">Work</a> <a href="https://elsewhere.com/">Out</a></body></html>', { 'site.css': 'body{color:red}', 'same.css': 'p{margin:0}' });
page(path.join(tmp, 'v1about'), '<html><head><link rel="stylesheet" href="a/site.css"></head><body LAYOUT><a href="../" data-pv-internal>Home</a> <a href="/services/">Services</a></body></html>', { 'site.css': 'body{color:red}' });
await uploadPages(store, { id, version: 1, pages: [{ page_id: 'home', path: '', dir: path.join(tmp, 'v1home') }, { page_id: 'ab12', path: 'about', dir: path.join(tmp, 'v1about') }] });

// Added in review: Services, with a stylesheet under the same name as the stored one but different (a fix rewrote it),
// and one exactly the same.
const svc = path.join(tmp, 'made-services');
page(svc, '<html><head><link rel="stylesheet" href="a/site.css"><link rel="stylesheet" href="a/same.css"><title>Services | Add Site</title></head><body LAYOUT><a href="/">Home</a> <a href="/about">About</a></body></html>', { 'site.css': 'body{color:blue}', 'same.css': 'p{margin:0}' });
const rows = [{ page_id: 'home', path: '', source_url: 'https://www.add-site.com/' }, { page_id: 'ab12', path: 'about', source_url: 'https://add-site.com/about' }, { page_id: 'cd34', path: 'services', source_url: 'https://add-site.com/services' }];
const prev = { version: 1, pages: [{ page_id: 'home', path: '', verdict: 'pass', files: 4 }, { page_id: 'ab12', path: 'about', verdict: 'pass', findings: 0 }] };
const base = path.join(tmp, 'job');
const { all, renamed, linked } = await assemblePages({ store, copyId: id, prev, rows, made: [{ page_id: 'cd34', path: 'services', source_url: 'https://add-site.com/services', dir: svc }], base, harness: new URL('../harness', import.meta.url).pathname, env: { ...process.env, PRESERVE_OFF: 'pageViews' } });

ok('every page, old then new', all.map((p) => p.path).join(',') === ',about,services', all.map((p) => p.path).join(','));
ok('old pages keep their row in the last version', all[0].entry?.files === 4 && all[1].entry?.verdict === 'pass');
const html = (p, l = 'desktop') => fs.readFileSync(path.join(all.find((x) => x.path === p).dir, `${l}.html`), 'utf8');
ok('home now links to the new page', /<a href="services\/" data-pv-internal="?"?>Services<\/a>/.test(html('')), html('').match(/<a[^>]*>Services<\/a>/)?.[0]);
ok('…on the phone layout too', /href="services\/"/.test(html('', 'mobile')));
ok('a link wired before stays as it was', /<a href="about\/" data-pv-internal[^>]*>About<\/a>/.test(html('')));
ok('a page not in the Preserve keeps its live address', html('').includes('href="https://www.add-site.com/work?x=1#top"') && html('').includes('href="https://elsewhere.com/"'));
ok('an old inner page links to the new page', /href="\.\.\/services\/"/.test(html('about')), html('about').match(/<a[^>]*>Services<\/a>/)?.[0]);
ok('the new page links back', /href="\.\.\/"[^>]*>Home/.test(html('services')) && /href="\.\.\/about\/"[^>]*>About/.test(html('services')));
ok('links counted', linked?.marked >= 5, JSON.stringify(linked));
const files = fs.readdirSync(path.join(svc, 'a')).sort();
ok('a stored name with other bytes gets its own name', renamed === 1 && files.includes('same.css') && !files.includes('site.css') && files.some((f) => /^site-[0-9a-f]{8}\.css$/.test(f)), files.join(' '));
ok('…and the new page points at it', new RegExp(`href="a/${files.find((f) => f.startsWith('site-'))}"`).test(html('services')));

// The next version: every page's layouts, and only the new page's own files.
const before = objects.size;
const up = await uploadPages(store, { id, version: 2, pages: all.map((p) => ({ page_id: p.page_id, path: p.path, dir: p.dir })) });
const manifest = JSON.parse(objects.get(`copies/${id}/v2/manifest.json`));
ok('version 2 has all three pages', manifest.pages.map((p) => p.page_id).join(',') === 'home,ab12,cd34');
ok('shared files: only the renamed one is new', up.files === 3 * 2 + 1 + 1 && objects.size === before + up.files, `${up.files} files`);
ok('the stored stylesheet is untouched', objects.get(`copies/${id}/a/site.css`).toString() === 'body{color:red}');

fs.rmSync(tmp, { recursive: true, force: true });
const failed = results.filter((r) => !r).length;
console.log(failed ? `${failed} of ${results.length} failed` : `add pages: all ${results.length} checks pass`);
process.exit(failed ? 1 : 0);
