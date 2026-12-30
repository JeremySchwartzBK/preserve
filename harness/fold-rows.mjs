// The fold-out rows of the phone page (questions and answers, the columns at the foot), tapped twice on the live page and
// here: a row that opens there must open here, and one that shuts on the second tap must shut. Five copies had passed
// with rows that opened and stayed open for good, and nothing had tapped them twice (Hikeep, Murs du Temps, Glacier,
// Landmark, SoccerMaxx; Shopify, 2026-12-29). Platforms other than Squarespace, phone only. PRESERVE_OFF=foldRowsCheck
import { PROFILES, sleep, markPromos, addStyle, gotoSteady } from './lib.mjs';

const MAX_ROWS = 8;       // rows tapped, from the foot of the page up
const GREW = 16;          // px a row must grow to have opened

// -> [{ name, rest, open, shut }] heights of each row before, after one tap and after the second
export async function probeFoldRows(browser, url, { rows = MAX_ROWS } = {}) {
  const ctx = await browser.newContext({ ...PROFILES.mobile.context, ignoreHTTPSErrors: true });
  try {
    const page = await ctx.newPage(); page.on('dialog', (d) => d.dismiss().catch(() => {}));
    await gotoSteady(page, url).catch(() => {}); await sleep(1500);
    await page.evaluate(markPromos).catch(() => {}); await addStyle(page, '[data-preserve-promo]{display:none!important}').catch(() => {});
    for (let i = 0; i < 24; i++) { const end = await page.evaluate(() => { const y = scrollY; scrollBy({ top: innerHeight * 1.4, behavior: 'instant' }); return scrollY === y; }).catch(() => true); await sleep(110); if (end) break; }
    await page.evaluate(markPromos).catch(() => {});
    const names = await page.evaluate((max) => {
      const said = new Set(), out = [];
      // (And a heading at the foot that takes a tap without saying so: Augustink's "Shop" column.)
      const all = [...document.querySelectorAll('details>summary,button[aria-expanded],[role="button"][aria-expanded],footer h2,footer h3,footer h4,footer h5')].filter((e) => {
        if (/^H\d$/.test(e.tagName) && (e.closest('summary,button,[role="button"],a[href]') || e.querySelector('a[href],button,summary'))) return false;
        if (e.closest('header,nav,dialog,[role="dialog"],[data-preserve-promo],[data-preserve-ui]') || e.matches('[aria-haspopup]:not([aria-haspopup=false])')) return false;
        const r = e.getBoundingClientRect(); return r.width > innerWidth * 0.5 && r.height >= 14 && r.height < 140 && e.checkVisibility({ visibilityProperty: true, opacityProperty: true });
      });
      for (const e of all.reverse()) {
        const t = (e.innerText || '').trim().replace(/\s+/g, ' ').toLowerCase().slice(0, 40); if (!t || said.has(t) || out.length >= max) continue;
        said.add(t); e.setAttribute('data-pv-foldrow', out.length); out.push(t);
      }
      return out;
    }, rows).catch(() => []);
    const res = [];
    for (let i = 0; i < names.length; i++) {
      const at = () => page.evaluate((i) => {
        const e = document.querySelector(`[data-pv-foldrow="${i}"]`); if (!e || !e.isConnected) return null;
        const box = e.closest('details') || (/^H\d$/.test(e.tagName) && Math.abs(e.parentElement.getBoundingClientRect().height - e.getBoundingClientRect().height) < 2 && e.parentElement.nextElementSibling ? e.parentElement.parentElement : e.parentElement); let r = e.getBoundingClientRect();
        if (r.top < 90 || r.bottom > innerHeight - 90) { scrollBy({ top: r.top - innerHeight * 0.4, behavior: 'instant' }); r = e.getBoundingClientRect(); }
        const x = r.left + Math.min(r.width / 2, 60), y = r.top + r.height / 2, h = document.elementFromPoint(x, y);
        // (The height of the page as well: a row can open a part that lies beside it, not in it.)
        return { x, y, hit: !!h && (e.contains(h) || h.contains(e)), h: Math.round(Math.max(box.getBoundingClientRect().height, 0)), page: document.documentElement.scrollHeight };
      }, i).catch(() => null);
      const a = await at(); if (!a || !a.hit) continue; await sleep(150);
      const p = (await at()) || a; await page.touchscreen.tap(p.x, p.y); await sleep(1000);
      const b = await at(); if (!b) continue; await sleep(150);
      const q = (await at()) || b; await page.touchscreen.tap(q.x, q.y); await sleep(1000);
      let c = await at(); if (c && c.h - a.h >= GREW) { await sleep(1200); c = await at(); }
      if (c) res.push({ name: names[i], rest: a.h, open: b.h, shut: c.h, went: Math.round(b.page - a.page) });
    }
    return res;
  } finally { await ctx.close().catch(() => {}); }
}

// { dead: rows that open there and not here, stays: rows that shut again there and not here }, among rows of the same
// words that stand alike (open or shut) on both pages before they are tapped.
export function foldRowFaults(live, copy) {
  const out = { dead: [], stays: [] }, by = new Map((copy || []).map((r) => [r.name, r]));
  for (const l of live || []) {
    const c = by.get(l.name); if (!c || l.open - l.rest < GREW) continue;
    if (c.open - c.rest < GREW) { if (c.rest - c.open < GREW && Math.abs(c.rest - l.rest) <= Math.max(GREW, l.rest * 0.25)) out.dead.push(l.name); continue; }
    if (l.shut - l.rest < GREW && c.shut - c.rest >= GREW) out.stays.push(l.name);
  }
  return out;
}
