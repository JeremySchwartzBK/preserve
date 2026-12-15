// Read a studio's brand from its own site (brand settings, piece 3): the colors the page actually shows, ranked by how
// much of it they cover, its heading / body / button fonts, its button corner shape and its icons. The owner then picks
// from these in Account settings → Brand; our best guess fills each slot first.
//
// Reads what the browser shows, so it works on any platform (platform-neutral rule). One page, one desktop window, no
// AI, about 15 seconds. Nothing is saved but the answer.
//
//   node brand-audit.mjs <url>            prints one line of JSON: { ok, url, colors, fonts, shape, icons, guess }
//                                         or { ok: false, error } (said to the owner, so plain words)
import { launch, hideOverlays, pastBotWall, isBotWall, sleep, VISITOR_PLATFORM_INIT } from './lib.mjs';

export const hex = (r, g, b) => '#' + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
export function parseHex(h) { const m = /^#?([0-9a-f]{6})$/i.exec(h || ''); if (!m) return null; const n = parseInt(m[1], 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
export const luminance = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
export function contrast(a, b) { const [x, y] = [luminance(parseHex(a)), luminance(parseHex(b))].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); }
const dist = (a, b) => { const p = parseHex(a), q = parseHex(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
const chroma = (h) => { const [r, g, b] = parseHex(h); return Math.max(r, g, b) - Math.min(r, g, b); };

// Near-identical colors (anti-aliasing, 1% tints) count as one: merged into the one covering most.
export function rank(weights, near = 14) {
  const list = Object.entries(weights).sort((a, b) => b[1] - a[1]);
  const out = [];
  for (const [c, w] of list) { const hit = out.find((o) => dist(o.color, c) < near); if (hit) hit.weight += w; else out.push({ color: c, weight: w }); }
  const total = out.reduce((s, o) => s + o.weight, 0) || 1;
  return out.map((o) => ({ color: o.color, share: Math.round((o.weight / total) * 1000) / 1000 })).filter((o) => o.share >= 0.005);
}

// The seven slots (four colors and the shape here; fonts are their own slots): our best first guess.
export function guess({ backgrounds, texts, accents, buttons, shape }) {
  const panel = backgrounds[0]?.color || '#ffffff';
  const readable = (list, on, min = 4.5) => list.find((o) => contrast(o.color, on) >= min)?.color;
  const ink = readable(texts, panel) || (luminance(parseHex(panel)) > 0.18 ? '#111111' : '#ffffff');
  // Accent: the site's own button color when it has one that stands out from the panel, else its most colorful color.
  const stands = (c) => contrast(c, panel) >= 1.6 || dist(c, panel) > 90;
  // A colorful button wins over a plain black, white or grey one (SquareKicker: a white menu button and a lime "Get
  // started"); buttons come largest first.
  const btns = buttons.filter((b) => b.bg && stands(b.bg));
  const btn = btns.find((b) => chroma(b.bg) > 60) || btns[0];
  const pool = [...accents, ...texts, ...backgrounds].filter((o) => stands(o.color));
  const accent = btn?.bg || pool.sort((a, b) => chroma(b.color) - chroma(a.color))[0]?.color || ink;
  const onAccent = btn?.ink && contrast(btn.ink, accent) >= 4.5 ? btn.ink : contrast('#ffffff', accent) >= contrast('#111111', accent) ? '#ffffff' : '#111111';
  return { panel, ink, accent, onAccent, shape: shape || 'rounded' };
}

// Runs in the page.
function read() {
  const toHex = (s) => {
    const m = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?/.exec(s || '');
    if (!m) return null;
    let a = m[4] == null ? 1 : m[4].endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
    if (a < 0.6) return null;
    return '#' + [m[1], m[2], m[3]].map((v) => Math.round(+v).toString(16).padStart(2, '0')).join('');
  };
  const W = innerWidth, H = innerHeight, FOLD = H * 3;  // the first three screens: what a visitor sees of the brand
  const bg = {}, text = {}, accent = {};
  const add = (m, c, w) => { if (c && w > 0) m[c] = (m[c] || 0) + w; };
  const visible = (el, cs) => cs.display !== 'none' && cs.visibility !== 'hidden' && +cs.opacity > 0.3;
  const area = (r) => Math.max(0, Math.min(r.right, W) - Math.max(r.left, 0)) * Math.max(0, Math.min(r.bottom, FOLD) - Math.max(r.top, 0));
  // Backgrounds: each element's own painted area, the page's first; a child painted over it takes its share.
  const all = [document.documentElement, document.body, ...document.body.querySelectorAll('*')];
  const painted = [];
  for (const el of all) {
    const cs = getComputedStyle(el);
    if (!visible(el, cs)) continue;
    const r = el.getBoundingClientRect();
    const a = el === document.documentElement || el === document.body ? W * FOLD : area(r);
    if (a < 4) continue;
    const c = toHex(cs.backgroundColor);
    if (c && cs.backgroundImage === 'none') painted.push({ el, c, a });
    // Text: what it says, by how much and how big.
    let own = '';
    for (const n of el.childNodes) if (n.nodeType === 3) own += n.textContent.trim();
    if (own && r.top < FOLD && r.bottom > 0) add(text, toHex(cs.color), own.length * parseFloat(cs.fontSize));
    // Lines, borders and icons in color count toward the accent pool.
    if (r.top < FOLD) {
      const bc = toHex(cs.borderTopColor); if (bc && parseFloat(cs.borderTopWidth) >= 1) add(accent, bc, (r.width + r.height) * parseFloat(cs.borderTopWidth));
      if (el instanceof SVGElement) { add(accent, toHex(cs.fill), a / 4); }
    }
  }
  for (const p of painted) {
    let inner = 0;
    for (const q of painted) if (q !== p && p.el.contains(q.el)) inner += q.a;
    add(bg, p.c, Math.max(0, p.a - inner));
  }
  // Buttons: links and buttons that look like buttons (a fill or a border, some padding, short words).
  const buttons = [];
  for (const el of document.querySelectorAll('a, button, input[type=submit], [role=button]')) {
    const cs = getComputedStyle(el); if (!visible(el, cs)) continue;
    const r = el.getBoundingClientRect(); if (r.width < 40 || r.height < 24 || r.height > 120 || r.top > FOLD * 2) continue;
    const words = (el.innerText || el.value || '').trim(); if (!words || words.length > 40) continue;
    const fill = toHex(cs.backgroundColor), line = parseFloat(cs.borderTopWidth) >= 1 ? toHex(cs.borderTopColor) : null;
    if (!fill && !line) continue;
    if (parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight) < 12) continue;
    const radius = parseFloat(cs.borderTopLeftRadius) || 0;
    buttons.push({ bg: fill, line, ink: toHex(cs.color), radius, height: Math.round(r.height), font: cs.fontFamily, weight: cs.fontWeight, upper: cs.textTransform === 'uppercase', words: words.slice(0, 40), area: r.width * r.height });
  }
  // Fonts by role: the family the browser actually drew with (first one it has), weighted by text.
  const fam = (el) => { const cs = getComputedStyle(el); return { family: cs.fontFamily, weight: cs.fontWeight, style: cs.fontStyle, upper: cs.textTransform === 'uppercase', spacing: cs.letterSpacing }; };
  const role = (sel, max = 30) => {
    const tally = {};
    for (const el of [...document.querySelectorAll(sel)].slice(0, 400)) {
      const t = (el.innerText || '').trim(); if (!t) continue;
      const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue;
      const f = fam(el); const k = JSON.stringify(f);
      tally[k] = (tally[k] || 0) + Math.min(t.length, 400) * parseFloat(getComputedStyle(el).fontSize);
    }
    return Object.entries(tally).sort((a, b) => b[1] - a[1]).slice(0, max).map(([k, w]) => ({ ...JSON.parse(k), weight_: w }));
  };
  // @font-face rules: read here where the browser lets us, else the sheet's address is fetched afterwards.
  const faces = [], remote = [];
  const takeRules = (rules, base) => {
    for (const r of rules) {
      if (r instanceof CSSFontFaceRule) faces.push({ family: r.style.getPropertyValue('font-family'), weight: r.style.getPropertyValue('font-weight') || '400', style: r.style.getPropertyValue('font-style') || 'normal', src: r.style.getPropertyValue('src'), base });
      else if (r.cssRules) takeRules(r.cssRules, base);
      if (r instanceof CSSImportRule && r.styleSheet) { try { takeRules(r.styleSheet.cssRules, r.styleSheet.href || base); } catch { if (r.href) remote.push(new URL(r.href, base).href); } }
    }
  };
  for (const sh of document.styleSheets) { try { takeRules(sh.cssRules, sh.href || location.href); } catch { if (sh.href) remote.push(sh.href); } }
  const loaded = [...document.fonts].filter((f) => f.status === 'loaded').map((f) => ({ family: f.family.replace(/^["']|["']$/g, ''), weight: f.weight, style: f.style }));
  const sheets = [...document.querySelectorAll('link[rel~=stylesheet][href], script[src]')].map((l) => l.href || l.src);
  const icons = [...document.querySelectorAll('link[rel~=icon], link[rel~=apple-touch-icon], link[rel=mask-icon], meta[property="og:image"]')]
    .map((l) => ({ rel: l.getAttribute('rel') || l.getAttribute('property'), href: l.href || l.content, sizes: l.getAttribute('sizes') || '', type: l.getAttribute('type') || '' }));
  return {
    bg, text, accent, buttons,
    fonts: { headings: role('h1, h2, h3', 4), body: role('p, li', 4), buttons: buttons.length ? null : null, loaded },
    sheets, faces, remote, icons, title: document.title, platform: document.querySelector('meta[name=generator]')?.content || '',
  };
}

// Where a font comes from, for the rights question later: Adobe (the studio's own kit), a free library, or a file the
// site uploaded itself.
export function fontSource(family, sheets) {
  const f = String(family || '').toLowerCase();
  if (/^(-apple-system|system-ui|helvetica|arial|georgia|times|sans-serif|serif|monospace|blinkmacsystemfont|segoe ui)/.test(f)) return 'system';
  if (sheets.some((s) => /use\.typekit\.net|p\.typekit\.net/.test(s))) return 'adobe?';
  if (sheets.some((s) => /fonts\.googleapis\.com|fonts\.bunny\.net/.test(s))) return 'free?';
  return 'unknown';
}
const firstFamily = (stack) => String(stack || '').split(',')[0].trim().replace(/^["']|["']$/g, '');

// Brand fonts (Jeremy 2026-12-15: free, Adobe and uploaded fonts all count): each font's files and where they come
// from. free = an open font (Google Fonts, Squarespace's library of Google fonts, Bunny); adobe = from Adobe Fonts (on
// the studio's own Adobe account, or on Squarespace's); upload = a file the site serves itself; system = a font every
// computer has. For an Adobe or uploaded font, the closest free font too (brand-font-match.py), for "Use substitute".
const unq = (s) => String(s || '').trim().replace(/^["']|["']$/g, '');
const SYSTEM = /^(-apple-system|system-ui|blinkmacsystemfont|segoe ui|helvetica( neue)?|arial|georgia|times( new roman)?|sans-serif|serif|monospace|verdana|tahoma|trebuchet ms|courier( new)?|ui-sans-serif|ui-serif)$/i;
function parseFaces(css, base) {
  const out = [];
  for (const m of String(css).matchAll(/@font-face\s*{([^}]*)}/gi)) {
    const prop = (n) => (new RegExp(`(?:^|;)\\s*${n}\\s*:\\s*([^;]+)`, 'i').exec(m[1]) || [])[1];
    out.push({ family: prop('font-family'), weight: prop('font-weight') || '400', style: prop('font-style') || 'normal', src: prop('src') || '', base });
  }
  return out;
}
const srcUrls = (src, base) => [...String(src).matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)].map((m) => { try { return new URL(m[1], base).href; } catch { return null; } }).filter((u) => u && /^https?:/.test(u));
export function fontKind(urls) {
  if (urls.some((u) => /(^|\.)typekit\.net\//.test(new URL(u).hostname + '/'))) return 'adobe';
  if (urls.some((u) => /fonts\.gstatic\.com|fonts\.bunny\.net|\/fonts\/libraries\/sqsp\//.test(u))) return 'free';
  return urls.length ? 'upload' : null;
}
async function fetchText(u, ms = 5000) {
  const c = new AbortController(); const t = setTimeout(() => c.abort(), ms);
  try { const r = await fetch(u, { signal: c.signal, headers: { 'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36' } }); return r.ok ? await r.text() : ''; }
  catch { return ''; } finally { clearTimeout(t); }
}
async function onGoogle(family) {
  return !!(await fetchText('https://fonts.googleapis.com/css2?family=' + encodeURIComponent(family).replace(/%20/g, '+'), 4000)).includes('@font-face');
}
async function closestFree(url, family) {
  const { execFileSync } = await import('node:child_process');
  const fs = await import('node:fs'); const os = await import('node:os'); const path = await import('node:path');
  const tmp = path.join(os.tmpdir(), `bf-${process.pid}-${Math.random().toString(36).slice(2)}`);
  try {
    const r = await fetch(url, { headers: { referer: url } }); if (!r.ok) return null;
    fs.writeFileSync(tmp, Buffer.from(await r.arrayBuffer()));
    return JSON.parse(execFileSync('python3', [new URL('./brand-font-match.py', import.meta.url).pathname, tmp, family], { timeout: 20000 }).toString());
  } catch { return null; } finally { fs.rmSync(tmp, { force: true }); }
}
async function fontFiles(raw) {
  const all = [...raw.faces.map((f) => ({ ...f, urls: srcUrls(f.src, f.base) }))];
  for (const u of [...new Set(raw.remote)].slice(0, 20)) all.push(...parseFaces(await fetchText(u), u).map((f) => ({ ...f, urls: srcUrls(f.src, f.base) })));
  const by = {};
  for (const f of all) { const k = unq(f.family).toLowerCase(); if (!k || !f.urls.length) continue; (by[k] ||= []).push({ weight: String(f.weight).trim(), style: String(f.style).trim(), urls: f.urls }); }
  return by;
}
export async function describeFont(family, by) {
  const name = unq(family);
  if (!name) return null;
  const faces = (by[name.toLowerCase()] || []).slice(0, 12);
  const urls = faces.flatMap((f) => f.urls);
  let kind = fontKind(urls);
  if (!kind) kind = SYSTEM.test(name) ? 'system' : null;
  const google = kind === 'free' || kind === 'system' ? kind === 'free' : await onGoogle(name);
  if (!kind) kind = google ? 'free' : 'unknown';
  const out = { family: name, kind, google, faces: kind === 'upload' ? faces : faces.map(({ urls: u, ...f }) => ({ ...f, urls: u.slice(0, 1) })) };
  if ((kind === 'adobe' || kind === 'upload') && !google) {
    const regular = faces.find((f) => /^(400|normal)$/.test(f.weight) && f.style === 'normal') || faces[0];
    const file = regular?.urls.find((u) => /woff2|woff|ttf|otf/i.test(u)) || regular?.urls[0];
    const m = file ? await closestFree(file, name) : null;
    if (m) { out.substitute = m.substitute; out.class = m.kind; }
  }
  return out;
}

function shapeOf(buttons) {
  if (!buttons.length) return null;
  const b = [...buttons].sort((p, q) => q.area - p.area)[0];
  if (b.radius >= b.height / 2 - 1) return 'pill';
  if (b.radius <= 2) return 'square';
  return 'rounded';
}

export async function audit(url, { timeout = 25000, shot = null } = {}) {
  const browser = await launch();
  try {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    await ctx.addInitScript(VISITOR_PLATFORM_INIT);
    const page = await ctx.newPage();
    let res;
    // A slow page that has drawn something by the deadline is read as it stands.
    try { res = await page.goto(url, { waitUntil: 'domcontentloaded', timeout }); }
    catch (e) {
      const drawn = await page.evaluate(() => !!document.body && document.body.innerText.trim().length > 20).catch(() => false);
      if (!drawn) return { ok: false, error: 'We couldn’t open that address. Check it and try again.' };
    }
    if (res && res.status() >= 400) return { ok: false, error: `That address answered with an error (${res.status()}). Check it and try again.` };
    await page.waitForLoadState('load', { timeout: 10000 }).catch(() => {});
    if (await page.evaluate(isBotWall).catch(() => false)) { await pastBotWall(page, url, { waits: [6000] }).catch(() => {}); }
    await hideOverlays(page).catch(() => {});
    await page.evaluate(() => document.fonts.ready).catch(() => {});
    await sleep(1500);
    const raw = await page.evaluate(read);
    if (shot) await page.screenshot({ path: shot }).catch(() => {});  // for our own checks only (BRAND_AUDIT_SHOT)
    const buttons = raw.buttons.sort((a, b) => b.area - a.area).slice(0, 8);
    const backgrounds = rank(raw.bg, 10).slice(0, 8);
    const texts = rank(raw.text).slice(0, 8);
    const accents = rank({ ...raw.accent, ...Object.fromEntries(buttons.filter((b) => b.bg).map((b) => [b.bg, b.area * 4])) }).slice(0, 8);
    const shape = shapeOf(buttons);
    const fonts = {
      heading: raw.fonts.headings.slice(0, 3).map((f) => ({ family: firstFamily(f.family), stack: f.family, weight: f.weight, style: f.style, upper: f.upper, source: fontSource(f.family, raw.sheets) })),
      body: raw.fonts.body.slice(0, 3).map((f) => ({ family: firstFamily(f.family), stack: f.family, weight: f.weight, style: f.style, source: fontSource(f.family, raw.sheets) })),
      button: buttons[0] ? { family: firstFamily(buttons[0].font), stack: buttons[0].font, weight: buttons[0].weight, upper: buttons[0].upper } : null,
    };
    const by = await fontFiles(raw);
    const [headingFont, bodyFont] = await Promise.all([describeFont(fonts.heading[0]?.family, by), describeFont(fonts.body[0]?.family, by)]);
    fonts.brand = { heading: headingFont, body: bodyFont };
    const icons = raw.icons.filter((i) => i.href && /^https?:/.test(i.href));
    const colors = { backgrounds, texts, accents, buttons: buttons.map(({ area, font, ...b }) => b) };
    return { ok: true, url: page.url(), title: raw.title, platform: raw.platform, colors, fonts, shape, icons, guess: guess({ ...colors, shape }) };
  } finally { await browser.close().catch(() => {}); }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const url = process.argv[2];
  const out = await audit(/^https?:\/\//i.test(url || '') ? url : `https://${url}`, { shot: process.env.BRAND_AUDIT_SHOT || null }).catch((e) => ({ ok: false, error: 'We couldn’t read that site. Try again, or pick your colors by hand.', internal: String(e.message).slice(0, 300) }));
  console.log(JSON.stringify(out));
}
