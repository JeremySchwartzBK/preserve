// The desktop header's own menus, hovered item by item on both pages. A store's header can hold six menus that open under
// the pointer, and nothing in the check looked at them unless they were Squarespace's: ten Shopify copies passed with at
// least one that opened nothing (Cranks and Coffee, Girlfriend, Tote Label, found by trying them by hand, 2026-12-27).
// Platforms other than Squarespace, desktop only. PRESERVE_OFF=headerMenuCheck
import { ruleOff } from './rules.mjs';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const MAX_ITEMS = 12, MAX_SAID = 18;
// At least this many of the 42 looked-at points must be newly covered on the live page before it counts as a menu.
export const MENU_POINTS = 2;

// What lies over the whole window, or blurs what is under it: the darkest see-through layer (0 to 1) and whether anything
// blurs. Run in the page. A menu that darkens or blurs the page behind it on the live site and leaves it bare in the copy
// opened in the right place with the right rows, and passed: Little Cup Coffee's (Shopify, 2027-01-02).
export const layersNow = () => {
  let dim = 0, blur = false; const W = innerWidth, H = innerHeight;
  const alpha = (c) => { const m = /^rgba\(.*,\s*([\d.]+)\)$|\/\s*([\d.]+)\)$/.exec(c); return m ? +(m[1] ?? m[2]) : c === 'transparent' ? 0 : 1; };
  const shown = (e) => { let o = 1; for (let q = e; q && q !== document.documentElement; q = q.parentElement) o *= +getComputedStyle(q).opacity; return o; };
  const blurs = (s) => /blur\((?!0(px)?\))/.test(s.backdropFilter || s.webkitBackdropFilter || '');
  for (const e of document.querySelectorAll('body *')) {
    const r = e.getBoundingClientRect(), s = getComputedStyle(e); if (s.display === 'none' || s.visibility === 'hidden') continue;
    const big = Math.min(r.right, W) - Math.max(r.left, 0) >= W * 0.85 && Math.min(r.bottom, H) - Math.max(r.top, 0) >= H * 0.6;
    if (big && /fixed|absolute|sticky/.test(s.position)) { const a = alpha(s.backgroundColor) * (alpha(s.backgroundColor) ? shown(e) : 0); if (a < 0.95) dim = Math.max(dim, a); if (blurs(s) && shown(e) > 0.1) blur = true; }
    if (big && /blur\((?!0(px)?\))/.test(s.filter) && shown(e) > 0.1) blur = true;
    for (const p of ['::before', '::after']) { const t = getComputedStyle(e, p); if (t.content === 'none' || t.display === 'none' || t.visibility === 'hidden' || !/fixed|absolute/.test(t.position) || parseFloat(t.width) < W * 0.85 || parseFloat(t.height) < H * 0.6) continue;
      if (t.position === 'absolute' && !big) continue; const o = +t.opacity * shown(e), a = alpha(t.backgroundColor) * o; if (a < 0.95) dim = Math.max(dim, a); if (blurs(t) && o > 0.1) blur = true; }
  }
  return { dim: Math.round(dim * 100) / 100, blur };
};
// What an open menu does to the page behind it on the live site and not in the copy: 'dim', 'blur' or null. Each side is
// { rest, open } of the above.
export const bareBehind = (live, copy) => {
  if (!live?.open || !live.rest || !copy?.open || !copy.rest) return null;
  if (live.open.blur && !live.rest.blur && !copy.open.blur) return 'blur';
  return live.open.dim - live.rest.dim >= 0.15 && copy.open.dim - copy.rest.dim < 0.05 ? 'dim' : null;
};

// { words of the item: points of the window that a part of the header newly covers while it is hovered }, and in
// "places" which of the points those are.
export async function probeHeaderMenus(page, places = {}, lists = {}, behind = {}, spots = {}) {
  await page.evaluate(() => scrollTo(0, 0)); await page.mouse.move(700, 885); await sleep(900);
  const items = await page.evaluate(([max, most, saidFirst]) => {
    const out = [], said = new Set();
    for (const e of document.querySelectorAll('header a,header button,header summary,header span,header li,[class*="header" i] a,[class*="header" i] summary,[class*="header" i] button,nav a')) {
      const t = (e.innerText || '').trim().replace(/\s+/g, ' ').toLowerCase(), r = e.getBoundingClientRect();
      if (!t || t.length > 26 || said.has(t) || r.width < 8 || r.height < 6 || r.top < 0 || r.top > 300) continue;
      const S = '[aria-haspopup]:not([aria-haspopup="false"]),[aria-expanded],summary', opens = saidFirst && (!!e.closest(S) || (r.height < 90 && !!e.querySelector(S)));
      if (r.top > 210 && !opens) continue;
      if (!e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
      const x = r.left + r.width / 2, y = r.top + r.height / 2, hit = document.elementFromPoint(x, y);
      if (!hit || !(hit === e || e.contains(hit) || hit.contains(e))) continue;
      said.add(t); out.push([t, x, y, opens]); if (!saidFirst && out.length >= max) break;
    }
    // The items that say they open something come first: Fiesta Factory has twelve plain links ahead of its five menus,
    // two of them dead in a copy that passed (Shopify, 2027-01-01). PRESERVE_OFF=menusSaidFirst
    return saidFirst ? [...out.filter((o) => o[3]), ...out.filter((o) => !o[3]).slice(0, max)].slice(0, Math.max(max, Math.min(most, out.length))) : out;
  }, [MAX_ITEMS, MAX_SAID, !ruleOff('menusSaidFirst')]);
  // What lies on each point of a grid under the header, and whether that is a part of a header or a menu.
  // And on six points just under the item itself: a small menu falls between the grid's points on one page and on two of
  // them on the other, where a bar above the header is left out of the copy (Grundig, 2027-01-01). PRESERVE_OFF=menuNearPoints
  const near = !ruleOff('menuNearPoints');
  const grid = (it) => page.evaluate((it) => {
    const ids = (window.__pvHmIds ||= new WeakMap()), out = [];
    const ofHeader = (e) => { for (let q = e; q && q !== document.body && q !== document.documentElement; q = q.parentElement) if (q.tagName !== 'MAIN' && q.matches('header,nav,[class*="mega" i],[class*="dropdown" i],[class*="submenu" i],[id*="header" i],[class*="section-header" i],[class*="site-header" i]')) return true; return false; };
    const at = []; for (const fx of [0.06, 0.2, 0.35, 0.5, 0.65, 0.8, 0.94]) for (const y of [150, 210, 270, 340, 430, 540]) at.push([innerWidth * fx, y]);
    if (it) for (const dx of [-40, 40]) for (const dy of [45, 75, 110]) at.push([it[0] + dx, it[1] + dy]);
    for (const [x, y] of at) {
      const e = document.elementFromPoint(x, y);
      if (e && !ids.has(e)) ids.set(e, (window.__pvHmN = (window.__pvHmN || 0) + 1));
      out.push([e ? ids.get(e) : 0, !!e && ofHeader(e), e ? e.tagName + '.' + (e.className?.baseVal ?? e.className ?? '') : '']);
    }
    return out;
  }, it);
  // The links in sight (see mixedHeaderMenus): their words, those on top of whatever else stands there.
  const links = (at) => page.evaluate((at) => { const was = new Map(); for (const [w, x, y] of [...document.querySelectorAll('a[href]')].slice(0, 3000).filter((e) => {
    const r = e.getBoundingClientRect(); if (r.width < 8 || r.height < 6 || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth || e.closest('main,#MainContent,footer') || !e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false;
    const h = document.elementFromPoint(r.left + Math.min(r.width / 2, 30), r.top + r.height / 2); return !!h && (e.contains(h) || h.contains(e));
  }).map((e) => { const r = e.getBoundingClientRect(); return [(e.innerText || '').trim().replace(/\s+/g, ' ').toLowerCase().slice(0, 40), Math.round(r.left), Math.round(r.top)]; })) if (w) was.set(w, was.has(w) ? null : [x, y]);
    const all = [...was].slice(0, 200); return at ? all : all.map(([w]) => w); }, !!at).catch(() => []);
  const bare = ruleOff('menuBackdrop') ? null : await page.evaluate(layersNow).catch(() => null);
  const seen0 = ruleOff('menuOwnList') ? null : new Set(await links());
  let rest = await grid(); const out = {};
  for (const [t, x, y] of items) {
    await page.mouse.move(700, 885); await sleep(350);
    const it = near ? [x, y] : null; if (it) rest = [...rest.slice(0, 42), ...(await grid(it)).slice(42)];
    await page.mouse.move(x, y, { steps: 5 }); await sleep(800);
    places[t] = (await grid(it)).flatMap((v, k) => (v[0] !== rest[k][0] && v[1] && !rest[k][1] ? [k] : []));
    if (bare && places[t].length) behind[t] = { rest: bare, open: await page.evaluate(layersNow).catch(() => null) };
    if (seen0 && places[t].length) {
      // (Once they stand still: SoccerMaxx's columns slide in one after the other for over a second.)
      let got = await links(true); for (let n = 0; n < 6; n++) { await sleep(300); const g = await links(true), same = JSON.stringify(g) === JSON.stringify(got); got = g; if (same) break; }
      const all = got.filter(([w]) => !seen0.has(w)); lists[t] = all.map(([w]) => w); spots[t] = { ...Object.fromEntries(all.filter(([, q]) => q)), '': [Math.round(x), Math.round(y)] }; }
    // What still stands there once the pointer has left is no menu of this item's: a window that came by itself while it
    // was pointed at (Fiesta Factory's rewards sign-up counted as the menu of three items; 2026-12-30). A menu may take
    // a moment to go. PRESERVE_OFF=menusLeave
    if (places[t].length && !ruleOff('menusLeave')) {
      const then = await grid(it), stay = (g) => places[t].filter((k) => g[k][0] === then[k][0] && g[k][0] !== rest[k][0]);
      await page.mouse.move(700, 885); let g = rest, left = places[t];
      for (let n = 0; n < 5 && left.length; n++) { await sleep(400); g = await grid(it); left = stay(g); }
      // (Or it goes only as the pointer moves off its link over the rest of the header, as Fiesta Factory's menus do; 2027-01-01.
      // Then out at the window's top: with no bar above the copy's header, 16 px down is still inside SoccerMaxx's open menu.)
      if (left.length) { await page.mouse.move(x, y, { steps: 3 }); await sleep(250); await page.mouse.move(x, 16, { steps: 8 }); await sleep(600); await page.mouse.move(x, -4, { steps: 2 }); await sleep(600); await page.mouse.move(700, 885); await sleep(300); g = await grid(it);
        // Pointed at once more, the link can bring a second window up over the first: another part, of the same make, so
        // the first has not gone (its own test, 2027-01-02).
        left = places[t].filter((k) => g[k][0] !== rest[k][0] && (g[k][0] === then[k][0] || g[k][2] === then[k][2])); }
      if (left.length) { places[t] = places[t].filter((k) => !left.includes(k)); rest = g; }
    }
    out[t] = places[t].length;
  }
  await page.mouse.move(700, 885); await sleep(350);
  return out;
}

// The items whose menu opens on the live page and shows nothing in the copy. An item the copy doesn't have is not judged here.
export function lostHeaderMenus(live, copy) {
  return Object.entries(live || {}).filter(([t, n]) => n >= MENU_POINTS && copy?.[t] === 0).map(([t]) => t);
}

// The items whose menu opens on both pages, but nowhere near the same place: not one looked-at point in common. Little
// Big Bikes' first menu opened in the corner of the window instead of under its link, and "it opens" was all that was
// asked (Shopify, 2026-12-28). PRESERVE_OFF=headerMenuPlace
export function strayHeaderMenus(live, copy) {
  return Object.entries(live || {}).filter(([t, a]) => a.length >= MENU_POINTS && copy?.[t]?.length >= MENU_POINTS && !a.some((k) => copy[t].includes(k))).map(([t]) => t);
}

// The items whose menu shows another item's list in the copy: at least three links that on the live page stand in
// another menu and not in this one. Primitive Skate's "Collections" came up with the whole Shop list above its own, and
// the check passed it, as both menus opened in the right place (Shopify, 2027-01-02). PRESERVE_OFF=menuOwnList
export function mixedHeaderMenus(live, copy) {
  return Object.entries(live || {}).filter(([t, own]) => own.length && (copy?.[t] || []).filter((w) => !own.includes(w) && Object.entries(live).some(([u, l]) => u !== t && l.includes(w))).length >= 3).map(([t]) => t);
}

// The items whose menu opens with the same links standing elsewhere in it: at least four, and four in ten of the links
// both sides show, more than 60 pixels from where the live page has them (the whole menu a little higher or lower, for
// a bar above the header that is left out of the copy, doesn't count; nor does a menu that moved sideways with its
// own item, where the store has added one before it since, as Glacier did; nor a name that stands there twice).
// Primitive Skate's Shop menu showed its six spaced columns pushed together in the corner, and Collections one long
// list for three columns: right links, right place on the page, nothing found (Shopify, 2027-01-02).
// PRESERVE_OFF=menuLaidOut
export function shiftedHeaderMenus(live, copy) {
  return Object.entries(live || {}).filter(([t, a]) => {
    const c = copy?.[t], both = Object.keys(a).filter((w) => w && c?.[w]); if (both.length < 4) return false;
    const dy = both.map((w) => c[w][1] - a[w][1]).sort((x, y) => x - y)[both.length >> 1], up = Math.abs(dy) <= 80 ? dy : 0, along = a[''] && c[''] ? c[''][0] - a[''][0] : 0;
    const off = both.filter((w) => (Math.abs(c[w][0] - a[w][0]) > 60 && Math.abs(c[w][0] - a[w][0] - along) > 60) || Math.abs(c[w][1] - a[w][1] - up) > 60).length;
    return off >= 4 && off >= both.length * 0.4;
  }).map(([t]) => t);
}
