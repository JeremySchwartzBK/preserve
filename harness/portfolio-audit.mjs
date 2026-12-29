// The free Portfolio Audit (plan: https://claude.ai/artifact/EFnZC3XkiCyNZVnWwQTT4B). A designer gives us their
// portfolio's address; for each client project in it we compare how the site looked at launch (the designer's own
// case-study picture, or an Internet Archive copy from around when the project was published) with how it looks now,
// and say which are still as built, which have small changes, which were redesigned, which are gone, and which we
// couldn't compare. The judgement and its cautious rules are in audit-judge.mjs.
//
// Strangers type these addresses into a public form, so every request the browser makes is checked (net-guard.mjs),
// we only load pages (no form is filled, nothing is pressed or downloaded), and the whole audit has a time limit.
//
//   node portfolio-audit.mjs <portfolio url> [--out DIR] [--max 15]     whole portfolio
//   node portfolio-audit.mjs --case <case study url> [--out DIR]       one project (for testing)
// Prints one line of JSON last: { ok, portfolio, projects: [...], cost, ms } or { ok: false, error } (plain words).
import fs from 'node:fs';
import path from 'node:path';
import dns from 'node:dns/promises';
import sharp from 'sharp';
import { launch, hideOverlays, isBotWall, sleep } from './lib.mjs';
import { guardContext, guardedGoto, refuseRequest, SAFE_CONTEXT } from './net-guard.mjs';
import { pickProjects, readCase, compare, decide, platformOf, findSite, identify, CATEGORIES } from './audit-judge.mjs';

// webSearch: look up an unlinked client site on the web by name (Jeremy 2026-12-28: held off, not standard yet).
// Addresses written out in the case study's own text are still tried, since they need no search.
export const LIMITS = { webSearch: process.env.AUDIT_WEB_SEARCH === 'on', projects: 15, pageMs: 30e3, auditMs: 10 * 60e3, concurrency: 3, pictureBytes: 15e6 };
const DESKTOP = { viewport: { width: 1440, height: 900 } };
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' };

// Links that are never a client's site: social, platforms, tools, booking and payment pages.
const NOT_CLIENT = /(^|\.)(instagram|facebook|linkedin|pinterest|twitter|x|youtube|youtu|tiktok|threads|dribbble|behance|vimeo|spotify|apple|google|goo|squarespace|wix|webflow|shopify|framer|wordpress|calendly|acuityscheduling|as|cal|honeybook|dubsado|moxieapp|stripe|paypal|bit|linktr|linktree|etsy|creativemarket|gumroad|medium|substack|mailchimp|list-manage|typeform|jotform|tally|notion|canva|adobe|typekit|fonts|unsplash|godaddy|wa|whatsapp|t|telegram|cookiedatabase|termly|iubenda|accessibe|userway|elfsight|tidio|intercom)\.[a-z.]+$/i;
const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, '').toLowerCase(); } catch { return ''; } };
// The registrable part of a name: studio.co.uk and studio.com.au, not co.uk and com.au (a short list does for this).
export const site = (h) => { const p = h.split('.'); return p.slice(/^(co|com|org|net|ac|gov|edu|ltd|plc|me|or|ne)\.[a-z]{2}$/.test(p.slice(-2).join('.')) ? -3 : -2).join('.'); };

// Open a page safely and let it settle: lazy pictures loaded by a slow scroll, then back to the top.
async function open(ctx, url, { scroll = 8000 } = {}) {
  const page = await ctx.newPage();
  page.setDefaultTimeout(LIMITS.pageMs);
  let resp = null, error = null;
  try {
    resp = await guardedGoto(page, url, { waitUntil: 'domcontentloaded', timeout: LIMITS.pageMs });
    await page.waitForLoadState('load', { timeout: 15e3 }).catch(() => {});
    await sleep(1500);
    if (await page.evaluate(isBotWall).catch(() => false)) await sleep(8000);
    for (let y = 0; y < scroll; y += 700) { await page.evaluate((v) => scrollTo(0, v), y).catch(() => {}); await sleep(90); }
    await page.evaluate(() => scrollTo(0, 0)).catch(() => {});
    await page.waitForLoadState('networkidle', { timeout: 6000 }).catch(() => {});
    await sleep(800);
  } catch (e) { error = String(e.message || e).split('\n')[0].slice(0, 200); }
  return { page, resp, error };
}

// Every link on the page, with its words (or its picture's alt text), and whether it wraps a picture.
const READ_LINKS = () => [...document.querySelectorAll('a[href]')].map((a) => {
  const img = a.querySelector('img');
  const text = (a.innerText || a.getAttribute('aria-label') || img?.alt || a.title || '').trim().replace(/\s+/g, ' ').slice(0, 90);
  return { href: a.href.split('#')[0], text, img: !!img || !!a.querySelector('[style*="background-image"]') };
}).filter((l) => /^https?:/.test(l.href));
const dedupe = (links) => { const seen = new Set(); return links.filter((l) => !seen.has(l.href) && seen.add(l.href)); };

// 1. The projects in the portfolio. Opens the page; when it is a home page that links to the portfolio, opens that.
export async function findProjects(ctx, url, cost) {
  let at = url;
  for (let round = 0; round < 2; round++) {
    const { page, error } = await open(ctx, at, { scroll: 20000 });
    if (error) { await page.close(); return { error: /refused/.test(error) ? 'We can’t open that address. Use your portfolio’s public address.' : 'We couldn’t open your portfolio. Check the address and try again.' }; }
    const finalUrl = page.url();
    const info = { url: finalUrl, title: await page.title().catch(() => ''), text: await page.evaluate(() => document.body?.innerText || '').catch(() => ''), links: dedupe(await page.evaluate(READ_LINKS).catch(() => [])) };
    await page.close();
    const own = site(host(finalUrl));
    // The rest is the AI's to sort; only links that are never a project are left out here.
    info.links = info.links.filter((l) => site(host(l.href)) === own
      ? !/^\/(cart|account|search|privacy|terms|cookie)/i.test(new URL(l.href).pathname)
      : !NOT_CLIENT.test(host(l.href)));
    const r = await pickProjects(info);
    cost.ai += r.cost;
    if (!r.data) return { error: 'We couldn’t read your portfolio this time. Please try again later.', internal: r.error };
    if (r.data.kind === 'home_with_portfolio_link' && r.data.index != null && info.links[r.data.index] && round === 0) {
      const next = info.links[r.data.index].href;
      if (site(host(next)) === own) { at = next; continue; }
    }
    const projects = dedupe((r.data.projects || []).map((p) => info.links[p.link] && { href: info.links[p.link].href, client: p.client, kind: p.kind }).filter(Boolean));
    if (!projects.length) return { error: r.data.kind === 'not_a_portfolio' ? 'We couldn’t find client projects on that page. Try the address of your portfolio or work page.' : 'We couldn’t find client projects on that page. Try the address of your portfolio or work page.' };
    return { portfolioUrl: finalUrl, projects: projects.slice(0, LIMITS.projects) };
  }
  return { error: 'We couldn’t find client projects on that page. Try the address of your portfolio or work page.' };
}

// Fetch a picture's bytes with the same checks as the browser, following at most 3 redirects ourselves.
async function fetchPicture(ctx, url) {
  let at = url;
  for (let hop = 0; hop < 4; hop++) {
    if (await refuseRequest(at)) return null;
    const r = await ctx.request.get(at, { maxRedirects: 0, timeout: 20e3, failOnStatusCode: false }).catch(() => null);
    if (!r) return null;
    if ([301, 302, 303, 307, 308].includes(r.status())) { const loc = r.headers().location; if (!loc) return null; at = new URL(loc, at).href; continue; }
    if (!r.ok() || +(r.headers()['content-length'] || 0) > LIMITS.pictureBytes) return null;
    const buf = await r.body().catch(() => null);
    return buf && buf.length <= LIMITS.pictureBytes ? buf : null;
  }
  return null;
}
// Squarespace serves pictures at the size asked for; ask for a large one (a platform hint that only adds).
const bigger = (src) => /squarespace-cdn\.com|static1\.squarespace\.com/.test(src) ? src.replace(/([?&])format=\d+w/, '$1format=1500w') + (/format=/.test(src) ? '' : (src.includes('?') ? '&' : '?') + 'format=1500w') : src;

const toJpeg = (buf, w) => sharp(buf, { limitInputPixels: 2.5e8 }).rotate().resize({ width: w, withoutEnlargement: true }).flatten({ background: '#ffffff' }).jpeg({ quality: 80 }).toBuffer();

// 2. One case-study page: the live link and the launch picture.
export async function readCaseStudy(ctx, caseUrl, cost) {
  const { page, error } = await open(ctx, caseUrl, { scroll: 15000 });
  if (error) { await page.close(); return { error }; }
  const own = site(host(page.url()));
  const data = await page.evaluate(() => {
    const pics = [...document.querySelectorAll('img')].map((i) => {
      const r = i.getBoundingClientRect();
      return { src: i.currentSrc || i.src || i.dataset.src || '', w: i.naturalWidth, h: i.naturalHeight, shown: r.width * r.height, top: r.top + scrollY };
    }).filter((p) => p.src && p.w >= 500 && p.h >= 250);
    const meta = (n) => document.querySelector(`meta[property="${n}"], meta[name="${n}"]`)?.content || null;
    return { title: document.title, text: document.body?.innerText || '', pics, og: meta('og:image'), published: meta('article:published_time') || meta('datePublished') || document.querySelector('time[datetime]')?.getAttribute('datetime') || null };
  }).catch(() => null);
  const links = dedupe(await page.evaluate(READ_LINKS).catch(() => [])).filter((l) => site(host(l.href)) !== own && !NOT_CLIENT.test(host(l.href)));
  await page.close();
  if (!data) return { error: 'page unreadable' };
  // Up to six candidate pictures: the largest shown first, then down the page; the share image as a last resort.
  const seen = new Set();
  let cands = data.pics.sort((a, b) => b.shown - a.shown).filter((p) => !seen.has(p.src.split('?')[0]) && seen.add(p.src.split('?')[0])).slice(0, 6);
  if (cands.length < 6 && data.og && !seen.has(data.og.split('?')[0])) cands.push({ src: data.og, w: 0, h: 0 });
  const pictures = [];
  for (const c of cands) {
    const buf = await fetchPicture(ctx, bigger(c.src));
    if (!buf) continue;
    try {
      const m = await sharp(buf).metadata();
      pictures.push({ src: c.src, w: m.width, h: m.height, buf, thumb: await toJpeg(buf, 512) });
    } catch {}
  }
  const r = await readCase({ url: caseUrl, title: data.title, text: data.text, links, pictures });
  cost.ai += r.cost;
  if (!r.data) return { error: r.error || 'ai' };
  const pick = r.data.picture != null ? pictures[r.data.picture] : null;
  return {
    client: r.data.client, liveUrl: r.data.live_link != null ? links[r.data.live_link]?.href || null : null,
    launch: pick ? { buf: await toJpeg(pick.buf, 1400), src: pick.src, source: 'portfolio', device: r.data.device === 'phone' ? 'phone' : 'desktop' } : null,
    whyNone: pick ? null : (r.data.why_none || null), website: r.data.is_website_project !== false, published: data.published,
    text: data.text.slice(0, 3000),
  };
}

// Does the name exist at all? The resolver behind a test machine's proxy can't tell, so a public resolver confirms a
// "no such name" before we ever call a site gone.
async function nameGone(h) {
  try { await dns.lookup(h); return false; } catch (e) { if (!['ENOTFOUND', 'ENODATA'].includes(e.code)) return false; }
  try {
    const r = await fetch(`https://dns.google/resolve?name=${encodeURIComponent(h)}&type=A`, { signal: AbortSignal.timeout(8000) });
    const j = await r.json();
    return j.Status === 3;
  } catch { return false; }
}

// 3. The live site now: what loads, where it leads, what it is built on, and its first screen.
export async function checkLive(browser, url, device = 'desktop') {
  const h = host(url);
  if (await nameGone(h)) return { dns: 'nxdomain' };
  const ctx = await browser.newContext({ ...SAFE_CONTEXT, ...(device === 'phone' ? PHONE : DESKTOP) });
  await guardContext(ctx);
  const urls = [];
  ctx.on('request', (r) => { if (urls.length < 400) urls.push(r.url()); });
  try {
    let { page, resp, error } = await open(ctx, url, { scroll: 5000 });
    let retryError = null, retryStatus = null;
    if (error && /refused/.test(error)) return { refused: true };
    if (error || (resp && resp.status() >= 400)) {
      await page.close(); await sleep(3000);
      ({ page, resp, error: retryError } = await open(ctx, url, { scroll: 5000 }));
      retryStatus = resp?.status() ?? null;
      if (!retryError && retryStatus && retryStatus < 400) error = null;
    }
    const check = { status: resp?.status() ?? null, retryStatus, error: error && retryError ? error : null, retryError, finalUrl: page.url() };
    if (!check.error) {
      await hideOverlays(page).catch(() => {});
      await sleep(600);
      Object.assign(check, await page.evaluate(() => ({ title: document.title, text: (document.body?.innerText || '').slice(0, 6000), html: document.documentElement.outerHTML.slice(0, 400000) })).catch(() => ({})));
      check.platform = platformOf({ html: check.html, urls });
      check.squarespace = check.platform === 'Squarespace';
      check.shot = await page.screenshot({ type: 'jpeg', quality: 80 }).catch(() => null);
      if (check.shot) check.shot = await toJpeg(check.shot, 1400);
      delete check.html;
    }
    return check;
  } finally { await ctx.close().catch(() => {}); }
}

// When the designer's picture can't be used: the Internet Archive's copy nearest the project's publish date, only
// when we know that date (an archive copy from years before could be the site before the designer's work).
export async function archiveLaunch(browser, url, published) {
  const t = published && new Date(published);
  if (!t || isNaN(t)) return null;
  const ts = t.toISOString().slice(0, 10).replace(/-/g, '');
  let snap;
  try {
    const r = await fetch(`https://archive.org/wayback/available?url=${encodeURIComponent(url)}&timestamp=${ts}`, { signal: AbortSignal.timeout(10e3) });
    snap = (await r.json())?.archived_snapshots?.closest;
  } catch { return null; }
  if (!snap?.available || !/^2\d{3}/.test(snap.status || '200')) return null;
  // Within about four months of the publish date; further off, it may not be the launched design.
  const at = new Date(`${snap.timestamp.slice(0, 4)}-${snap.timestamp.slice(4, 6)}-${snap.timestamp.slice(6, 8)}`);
  if (Math.abs(at - t) > 120 * 864e5) return null;
  const ctx = await browser.newContext({ ...SAFE_CONTEXT, ...DESKTOP });
  await guardContext(ctx);
  try {
    const { page, error } = await open(ctx, snap.url.replace(/\/web\/(\d+)\//, '/web/$1if_/'), { scroll: 3000 });
    if (error) return null;
    const shot = await page.screenshot({ type: 'jpeg', quality: 80 }).catch(() => null);
    return shot ? { buf: await toJpeg(shot, 1400), src: snap.url, source: 'archive', device: 'desktop', at: at.toISOString().slice(0, 10) } : null;
  } finally { await ctx.close().catch(() => {}); }
}

// Addresses written out in the case study's text (not linked), then web search: up to three candidates, each opened
// and checked. Returns { liveUrl, check, look, found } for the first that is clearly the client's, or null.
const TEXT_DOMAIN = /\b(?:https?:\/\/)?((?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|co|uk|org|net|io|studio|design|com\.au|co\.uk|ca|us|shop|store|art|me|co\.nz|ie|de|fr|nl))\b/gi;
async function searchSite(browser, rec, cost) {
  const own = site(host(rec.caseUrl || ''));
  const cands = [];
  const add = (u, how) => { const h = host(/^https?:/.test(u) ? u : `https://${u}`); if (h && site(h) !== own && !NOT_CLIENT.test(h) && !cands.some((c) => site(c.h) === site(h))) cands.push({ h, url: `https://${h}/`, how }); };
  for (const m of (rec.caseText || '').matchAll(TEXT_DOMAIN)) add(m[1], 'named in your case study');
  if (cands.length < 3 && LIMITS.webSearch) {
    const r = await findSite({ client: rec.client, caseUrl: rec.caseUrl, text: rec.caseText });
    cost.ai += r.cost;
    for (const c of r.data?.candidates || []) add(c.url, 'found by its name');
  }
  let different = null;
  for (const c of cands.slice(0, 3)) {
    const check = await checkLive(browser, c.url, rec.launch.device || 'desktop');
    if (!check.shot || check.error || check.refused || goneLike(check)) continue;
    const id = await identify({ launch: rec.launch.buf, live: check.shot, liveUrl: c.url, title: check.title, text: check.text, client: rec.client });
    cost.ai += id.cost;
    if (id.data?.same_business !== 'yes') continue;
    const a = await compare({ launch: rec.launch.buf, live: check.shot, liveUrl: c.url, client: rec.client, source: rec.launch.source, device: rec.launch.device });
    cost.ai += a.cost;
    if (!a.data || a.data.confidence === 'low' || !['same_design', 'same_design_small_changes'].includes(a.data.verdict)) { different ||= c.url; continue; }
    return { liveUrl: c.url, check, look: a.data, found: { how: c.how, evidence: id.data.evidence } };
  }
  return different ? { maybeUrl: different } : null;
}
const goneLike = (check) => check.dns === 'nxdomain' || (check.status && check.status >= 400);

// One project end to end. `p` is { href, client, kind } from findProjects (or a bare case-study address; `live` set
// only in tests, to give the live address a hand audit found when the page has none).
export async function auditProject(browser, p, cost, outDir, n) {
  const rec = { caseUrl: p.kind === 'live_client_site' ? null : p.href, client: p.client || null };
  if (p.kind === 'live_client_site') { rec.liveUrl = p.href; rec.whyNone = 'a link straight to the site with no project page'; }
  else {
    const ctx = await browser.newContext({ ...SAFE_CONTEXT, ...DESKTOP });
    await guardContext(ctx);
    try {
      const c = await readCaseStudy(ctx, p.href, cost);
      if (c.error) { rec.caseError = c.error; }
      else Object.assign(rec, { client: c.client || rec.client, liveUrl: p.live || (p.ignoreLink ? null : c.liveUrl), launch: c.launch, whyNone: c.whyNone, website: c.website, published: c.published, caseText: c.text });
    } finally { await ctx.close().catch(() => {}); }
  }
  // No link to the live site: look for it by name, and use it only when it is clearly this client's site, still in
  // the design from the case study. A found site never counts as redesigned or gone (it may be the wrong site).
  if (!rec.liveUrl && rec.launch && rec.website !== false && rec.client && !p.noSearch) {
    const f = await searchSite(browser, rec, cost).catch(() => null);
    rec.searched = LIMITS.webSearch;
    if (f) Object.assign(rec, f);
  }
  delete rec.caseText;
  if (rec.liveUrl && !rec.found) {
    const check = await checkLive(browser, rec.liveUrl, rec.launch?.device || 'desktop');
    if (check.refused) rec.refused = true;
    rec.check = check;
    if (!rec.launch && !check.error && check.shot) rec.launch = await archiveLaunch(browser, rec.liveUrl, rec.published).catch(() => null);
    if (rec.launch && check.shot) {
      const args = { launch: rec.launch.buf, live: check.shot, liveUrl: rec.liveUrl, client: rec.client, source: rec.launch.source, device: rec.launch.device };
      const a = await compare(args); cost.ai += a.cost; rec.look = a.data || { error: a.error };
      if (a.data?.verdict === 'redesigned' && a.data.confidence === 'high') { const b = await compare(args); cost.ai += b.cost; rec.second = b.data || { error: b.error }; }
    }
  }
  if (rec.caseError && !rec.liveUrl) Object.assign(rec, { decision: { category: 'unclear', reason: 'We couldn’t open this project’s page.', basis: 'none' } });
  else rec.decision = decide(rec);
  // Pictures go to files beside the result; the record keeps only their names.
  if (outDir) {
    if (rec.launch?.buf) { fs.writeFileSync(path.join(outDir, `launch-${n}.jpg`), rec.launch.buf); rec.launch.file = `launch-${n}.jpg`; }
    if (rec.check?.shot) { fs.writeFileSync(path.join(outDir, `live-${n}.jpg`), rec.check.shot); rec.check.file = `live-${n}.jpg`; }
  }
  if (rec.launch) delete rec.launch.buf;
  if (rec.check) { delete rec.check.shot; delete rec.check.text; }
  return rec;
}

export async function auditPortfolio(url, { outDir = null, max = LIMITS.projects } = {}) {
  const t0 = Date.now();
  const cost = { ai: 0 };
  if (outDir) fs.mkdirSync(outDir, { recursive: true });
  const browser = await launch();
  try {
    const ctx = await browser.newContext({ ...SAFE_CONTEXT, ...DESKTOP });
    await guardContext(ctx);
    const found = await findProjects(ctx, url, cost).finally(() => ctx.close().catch(() => {}));
    if (found.error) return { ok: false, error: found.error, internal: found.internal, cost: +cost.ai.toFixed(4), ms: Date.now() - t0 };
    const todo = found.projects.slice(0, max).map((p, i) => [p, i]);
    const projects = [];
    await Promise.all(Array.from({ length: LIMITS.concurrency }, async () => {
      while (todo.length) {
        const [p, i] = todo.shift();
        if (Date.now() - t0 > LIMITS.auditMs) { projects[i] = { caseUrl: p.href, client: p.client, decision: { category: 'unclear', reason: 'We ran out of time before we got to this one.', basis: 'none' } }; continue; }
        projects[i] = await auditProject(browser, p, cost, outDir, i).catch((e) => ({ caseUrl: p.href, client: p.client, internal: String(e.message).slice(0, 200), decision: { category: 'unclear', reason: 'We couldn’t check this one this time.', basis: 'none' } }));
      }
    }));
    const counts = Object.fromEntries(CATEGORIES.map((c) => [c, projects.filter((p) => p.decision.category === c).length]));
    return { ok: true, portfolio: found.portfolioUrl, projects, counts, cost: +cost.ai.toFixed(4), ms: Date.now() - t0 };
  } finally { await browser.close().catch(() => {}); }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args.splice(i, 2)[1] : null; };
  const outDir = opt('--out'), max = +(opt('--max') || LIMITS.projects), one = opt('--case'), live = opt('--live');
  let out;
  if (one) {
    const browser = await launch(); const cost = { ai: 0 };
    if (outDir) fs.mkdirSync(outDir, { recursive: true });
    try { out = { ok: true, project: await auditProject(browser, { href: one, live }, cost, outDir, 0), cost: +cost.ai.toFixed(4) }; }
    finally { await browser.close(); }
  } else out = await auditPortfolio(args[0], { outDir, max });
  console.log(JSON.stringify(out));
}
