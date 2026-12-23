// Links between the pages of a copy (design A4). When a copy has more than one page, a link on one page that points to
// another captured page becomes a relative link to that page of the copy, marked data-pv-internal so the replica note
// (build.mjs REPLICA_SCRIPT) lets it navigate. Every other link keeps showing the "snapshot" notice. With one page
// (every copy so far) nothing is marked.
//
// pages: [{path, source_url, dir}] where path is the page's address inside the copy ('' = entry page, 'work/kosa') and
// dir holds its desktop.html and mobile.html.
// Usage: node link-pages.mjs <pages.json>
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import * as cheerio from 'cheerio';
import { pageViews, viewQuery } from './page-views.mjs';

// The same page whatever the trailing slash, case of the host, "www." or query string.
const key = (u) => { const x = new URL(u); return x.hostname.replace(/^www\./, '').toLowerCase() + (x.pathname.replace(/\/+$/, '') || '/'); };

// Relative address from the page at `from` to the page at `to` (both copy paths), served as <path>/ by the viewer.
export const relPath = (from, to) => '../'.repeat(from ? from.split('/').length : 0) + (to ? `${to}/` : '') || './';

// views: what page-views.mjs made (page path + '\n' + query -> number): such a link opens the page at that view.
export function linkPages(pages, views = new Map()) {
  const byKey = new Map(pages.map((p) => [key(p.source_url), p]));
  let marked = 0;
  if (pages.length < 2) return { marked };
  for (const p of pages) for (const layout of ['desktop', 'mobile']) {
    const file = path.join(p.dir, `${layout}.html`);
    const $ = cheerio.load(fs.readFileSync(file, 'utf8'));
    $('a[href]').each((_, el) => {
      const href = $(el).attr('href');
      if (!href || href.startsWith('#') || /^(mailto|tel|javascript):/i.test(href)) return;
      let u; try { u = new URL(href, p.source_url); } catch { return; }
      if (!/^https?:$/.test(u.protocol)) return;
      const target = byKey.get(key(u.href));
      if (!target) return;
      const view = u.hash ? null : views.get(target.path + '\n' + viewQuery(u.href));
      if (view) $(el).attr('href', (target === p ? '' : relPath(p.path, target.path)) + '#pv-view=' + view).attr('data-pv-internal', '');
      else $(el).attr('href', (target === p && u.hash ? '' : relPath(p.path, target.path)) + u.hash).attr('data-pv-internal', '');
      marked++;
    });
    fs.writeFileSync(file, $.html());
  }
  return { marked };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const pages = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
  let v = { views: new Map(), made: 0, tried: 0 };
  try { v = await pageViews(pages); } catch (e) { console.error(`page views: ${String(e.message).split('\n')[0]}`); }
  console.log(JSON.stringify({ ...linkPages(pages, v.views), views: v.made, viewsTried: v.tried }));
}
