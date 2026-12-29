// A link to a saved page "with something after the question mark" often opens that page showing only some of its
// items: a portfolio by category, a list by tag. The site's server leaves the other items out. link-pages.mjs treats
// the address as the page itself, so three arrows to three categories all opened the same full page (2026-12-23).
//
// For each such link, the live address is fetched once and its links are compared with the saved page's: when it is
// the saved page with some of its links gone, the parts of the saved page that hold only gone links (the items left
// out) are marked data-pv-vw with the view's number, and the link opens the saved page at #pv-view=<number>, where a
// small script hides them. Anything else (the address shows another page, or the same page, or can't be fetched) gets
// no view and the link opens the whole page as before. Nothing about the platform is assumed.
import fs from 'node:fs';
import path from 'node:path';
import * as cheerio from 'cheerio';
import { ruleOff } from './rules.mjs';

const TRACKING = /^(utm_\w+|fbclid|gclid|mc_[ce]id|ref|source|_gl|_ga|igshid|password)$/i;
// What comes after the question mark, without tracking words and in a fixed order ('' when nothing is left).
export const viewQuery = (u) => { const q = [...new URL(u).searchParams].filter(([k]) => !TRACKING.test(k)).sort(([a, x], [b, y]) => (a + '=' + x < b + '=' + y ? -1 : 1)); return q.length ? '?' + new URLSearchParams(q).toString() : ''; };
const pageKey = (u) => { const x = new URL(u); return x.hostname.replace(/^www\./, '').toLowerCase() + (x.pathname.replace(/\/+$/, '') || '/'); };
const fullKey = (u) => pageKey(u) + viewQuery(u);
const linkKeys = ($, base) => { const out = new Map(); $('a[href]').each((_, el) => { const h = $(el).attr('href'); if (!h || h.startsWith('#') || /^(mailto|tel|javascript):/i.test(h)) return; let u; try { u = new URL(h, base); } catch { return; } if (/^https?:$/.test(u.protocol)) out.set(el, fullKey(u.href)); }); return out; };

export const VIEWS_SCRIPT = `<script id="preserve-views">(function(){var d=document.documentElement;function go(){var m=/^#pv-view=(\\d+)$/.exec(location.hash);if(m)d.setAttribute('data-pv-view',m[1]);else d.removeAttribute('data-pv-view')}go();addEventListener('hashchange',go)})()</script>`;
const viewsCss = (ids) => `<style id="preserve-views-css">${ids.map((i) => `html[data-pv-view="${i}"] [data-pv-vw~="${i}"]`).join(',')}{display:none!important}</style>`;

const liveHtml = async (url) => {
  const r = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(20000), headers: { 'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36', accept: 'text/html' } });
  if (!r.ok || !/html/i.test(r.headers.get('content-type') || '')) return null;
  return r.text();
};

// pages as in link-pages.mjs. Returns { views: Map(pagePath + '\n' + query -> number), made, tried }.
export async function pageViews(pages, { fetchHtml = liveHtml, max = 8 } = {}) {
  const views = new Map(), out = { views, made: 0, tried: 0 };
  if (pages.length < 2 || ruleOff('pageViews')) return out;
  const byKey = new Map(pages.map((p) => [pageKey(p.source_url), p]));
  // The addresses asked for, in the order the pages link to them.
  const wanted = new Map();
  for (const p of pages) for (const layout of ['desktop', 'mobile']) {
    const file = path.join(p.dir, `${layout}.html`); if (!fs.existsSync(file)) continue;
    const $ = cheerio.load(fs.readFileSync(file, 'utf8'));
    $('a[href]').each((_, el) => {
      let u; try { u = new URL($(el).attr('href'), p.source_url); } catch { return; }
      if (!/^https?:$/.test(u.protocol) || u.hash) return;
      const target = byKey.get(pageKey(u.href)), q = viewQuery(u.href);
      if (target && q && !wanted.has(target.path + '\n' + q) && wanted.size < max) wanted.set(target.path + '\n' + q, { target, q });
    });
  }
  // Views made before (pages added to a Preserve later run this again over every page) keep their numbers: new ones
  // count on from the highest already on any page.
  let n = 0;
  for (const p of pages) for (const layout of ['desktop', 'mobile']) {
    const file = path.join(p.dir, `${layout}.html`); if (!fs.existsSync(file)) continue;
    for (const m of fs.readFileSync(file, 'utf8').matchAll(/data-pv-vw="([\d ]+)"/g)) for (const x of m[1].split(' ')) n = Math.max(n, +x || 0);
  }
  const marks = new Map(); // file -> [[ids of marked nodes by index]]
  for (const [k, { target, q }] of wanted) {
    out.tried++;
    const src = new URL(target.source_url); src.search = q; src.hash = '';
    let html = null; try { html = await fetchHtml(src.href); } catch { /* no view */ }
    if (!html) continue;
    const there = new Set(linkKeys(cheerio.load(html), src.href).values());
    const id = n + 1; let ok = true; const todo = [];
    for (const layout of ['desktop', 'mobile']) {
      const file = path.join(target.dir, `${layout}.html`); if (!fs.existsSync(file)) continue;
      const $ = marks.get(file) || cheerio.load(fs.readFileSync(file, 'utf8')); marks.set(file, $);
      const mine = linkKeys($, target.source_url), here = new Set(mine.values());
      const gone = new Set([...here].filter((x) => !there.has(x))), kept = [...here].filter((x) => there.has(x)), fresh = [...there].filter((x) => !here.has(x));
      // The saved page with some links gone: most of what the address shows is on the saved page, and something is left.
      if (!gone.size || kept.length < 2 || fresh.length > Math.max(2, there.size * 0.2)) { ok = false; break; }
      const hide = new Set();
      for (const [el, key] of mine) {
        if (!gone.has(key)) continue;
        let cur = el;
        for (let up = cur.parent; up && up.type === 'tag' && !/^(body|html|main)$/.test(up.name); up = up.parent) {
          if ($(up).find('a[href]').toArray().some((a) => !mine.has(a) || !gone.has(mine.get(a)))) break;
          cur = up;
        }
        hide.add(cur);
      }
      todo.push([$, [...hide]]);
    }
    if (!ok || !todo.length) continue;
    for (const [$, list] of todo) for (const el of list) $(el).attr('data-pv-vw', (($(el).attr('data-pv-vw') || '') + ' ' + id).trim());
    views.set(k, id); n++; out.made++;
  }
  for (const [file, $] of marks) {
    const ids = [...new Set($('[data-pv-vw]').toArray().flatMap((e) => $(e).attr('data-pv-vw').split(' ')))];
    if (!ids.length) continue;
    $('#preserve-views,#preserve-views-css').remove();
    $('head').append(viewsCss(ids) + VIEWS_SCRIPT);
    fs.writeFileSync(file, $.html());
  }
  return out;
}
