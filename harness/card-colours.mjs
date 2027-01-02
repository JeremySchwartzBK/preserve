// The colours on a product card. A press on one shows the product in that colour: another photo, another dot with the
// ring, often another name or price. The theme's code does it, and that code is dropped. The press recorder
// (interact.mjs) tries some forty controls of a page, and a store's front page can hold 140 such dots, so most did
// nothing in the copy (Steeltown Garage, Yellowbox); Spence's card takes its photos out and puts others in, which the
// press recorder leaves alone (Shopify working set, 2027-01-02).
//
//   capture  recordCardColours(page): in other tabs of the same page, so nothing here touches the page being saved. Every
//            colour of every card is pressed once with a real pointer (themes listen in too many ways for made-up events),
//            and the card's photo, its photo while the pointer is there, its words and the look of its dots are read.
//            What was read goes on the same card of the page being saved: data-pv-cc on the card (id, h = the pointer alone shows a colour, e = what
//            changes on the dots: [part, pseudo-element, property, its value for each colour], t = words: [part, its
//            words for each colour]), data-pv-cck (card:colour) on the dots, data-pv-ccj on their parts, data-pv-cct on
//            words, and the photos' addresses on the photo itself (data-pv-ccsrc-0, -1, ...; export-static.mjs points
//            them at the saved files).
//   copy     CARD_COLOURS_SCRIPT shows a colour when its dot is pressed.
//
// Nothing here knows a theme: a line of small equal parts on a card with a photo, whose press changes the photo.
// Platforms other than Squarespace. PRESERVE_OFF=cardColours
import { sleep, otherPlatform, OVERLAY_SELECTORS, markPromos } from './lib.mjs';
import { ruleOff } from './rules.mjs';

const PROPS = ['content', 'display', 'opacity', 'backgroundColor', 'color', 'width', 'height', 'transform', 'boxShadow', 'outline', 'outlineOffset', 'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth', 'borderTopStyle', 'borderRightStyle', 'borderBottomStyle', 'borderLeftStyle', 'borderTopColor', 'borderRightColor', 'borderBottomColor', 'borderLeftColor'];

// In the page: the cards, and how to read one.
const TOOLS = ([max, PROPS]) => {
  const SEL = ['swatch', 'color', 'colour', 'variant', 'option'].map((w) => `[class*="${w}" i]`).join(',') + ',[data-swatch]';
  const seen = (e) => e.checkVisibility({ checkVisibilityCSS: true }); // (a card may still be waiting to fade in)
  const one = (s) => String(s || '').replace(/\s+/g, ' ').trim();
  const small = (e) => { const r = e.getBoundingClientRect(); return r.width >= 8 && r.width <= 90 && r.height >= 8 && r.height <= 90; };
  const clear = (e, top, all) => { let o = 1; for (let a = e; a && a !== top.parentElement && !all.every((x) => a !== x && a.contains(x)); a = a.parentElement) o *= +getComputedStyle(a).opacity; return o; };
  const photos = (card) => { const q = card.getBoundingClientRect(); return [...card.querySelectorAll('img')].filter((i) => { const r = i.getBoundingClientRect(); const x = r.left + r.width / 2; return r.width >= 100 && r.height >= 80 && x > q.left && x < q.right; }); };
  const T = window.__pvCC = {
    photos,
    // The photo one sees: of several in the same place, the last one that is not see-through. (What holds them all does not
    // count: a card that waits to fade in is see-through as a whole, and its colours answer all the same. Burnside.)
    photo: (card) => { const all = photos(card); return all.filter((i) => i.checkVisibility({ checkVisibilityCSS: true }) && clear(i, card, all) > 0.5).pop() || null; },
    address: (i) => { if (!i) return null; const u = i.currentSrc || i.src; return /^https?:/.test(u) ? u : null; },
    words: (card, P) => [...card.querySelectorAll('*')].filter((e) => !P.contains(e) && !e.children.length && one(e.textContent) && !e.closest('script,style,noscript,template,svg,select') && e.checkVisibility()),
    parts: (c) => [c, ...c.querySelectorAll('*')].slice(0, 8),
    look: (c) => T.parts(c).flatMap((e) => ['', '::before', '::after'].map((p) => { const s = getComputedStyle(e, p || null); return p && (s.content === 'none' || s.content === 'normal') ? null : PROPS.map((k) => (k === 'content' && !p ? '' : s[k])); })),
    // Where a pointer lands on this dot and on no other: its middle, or a place beside it (on phones each of Spence's dots
    // has a wide touch area that lies over the middle of the dot before it).
    spot: (c, box) => { const r = c.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2; for (const dx of [0, -4, 4, -8, 8, -12, 12, -16, 16]) { const h = document.elementFromPoint(x + dx, y); if (h && box.contains(h)) return [x + dx, y]; } return null; },
    path: (e, top) => { const o = []; for (; e && e !== top; e = e.parentElement) o.unshift([[...e.parentElement.children].indexOf(e), e.tagName]); return e ? o : null; },
    at: (top, path) => { let e = top; for (const [i, t] of path || []) { e = e.children[i]; if (!e || e.tagName !== t) return null; } return path ? e : null; },
    cards: () => {
      const all = [...document.querySelectorAll(SEL)].filter((e) => small(e) && !e.closest('header,footer,nav,a[href],svg,dialog,[role="dialog"],[data-preserve-promo]') && !e.querySelector('a[href]') && seen(e));
      const set = new Set(all), got = [], used = new Set();
      // The dot itself: where one such part sits in another of the same size, the inner one is what the theme listens on.
      const dots = all.filter((e) => ![...e.querySelectorAll(SEL)].some((x) => set.has(x) && x.getBoundingClientRect().width >= e.getBoundingClientRect().width * 0.6));
      for (const d of dots) {
        if (got.length >= max) break;
        let P = d.parentElement; while (P && P !== document.body && dots.filter((x) => P.contains(x)).length < 2) P = P.parentElement;
        if (!P || P === document.body || used.has(P)) continue; used.add(P);
        const cs = dots.filter((x) => P.contains(x) && x.tagName === d.tagName); if (cs.length < 2 || cs.length > 12) continue;
        let card = P; while (card && card !== document.body && !(T.photos(card).length && card.getBoundingClientRect().height > 220)) card = card.parentElement;
        if (!card || card === document.body || card.getBoundingClientRect().width > 900 || got.some((g) => g.card === card || g.card.contains(card) || card.contains(g.card))) continue;
        // Each dot with the small boxes round it that hold nothing else: the ring is often drawn on one of those.
        const box = cs.map((c) => { while (c.parentElement !== P && small(c.parentElement) && !c.parentElement.closest('a[href]')) c = c.parentElement; return c; });
        const a = card.querySelector('a[href*="/"]');
        got.push({ card, P, cs: box, hit: cs, sig: [cs.length, cs.map((c) => one(c.getAttribute('aria-label') || c.title || c.textContent || c.getAttribute('value'))).join('/'), one((a && a.getAttribute('href') || '').split('?')[0].split('/').pop()) || one(card.textContent).slice(0, 60) || (T.photos(card)[0].getAttribute('src') || '').split('?')[0].split('/').pop()].join('|') });
      }
      return got;
    },
  };
};

export async function recordCardColours(page, { touch = false, maxCards = 60, budgetMs = 110000, tabs = 3 } = {}) {
  const out = { cards: 0, kept: 0 }; if (!otherPlatform() || ruleOff('cardColours')) return out;
  const t0 = Date.now(), open = [];
  try {
    await page.evaluate(TOOLS, [maxCards, PROPS]);
    // (A product shown twice on a page is pressed once: both its cards take the record.)
    const list = await page.evaluate(() => { const o = new Map(); for (const g of window.__pvCC.cards()) o.set(g.sig, g.cs.length); return [...o]; });
    out.cards = list.length; if (!out.cards) return out;
    const colours = list.reduce((n, x) => n + x[1], 0), share = Math.min(tabs, Math.ceil(colours / 20)), size = page.viewportSize();
    const parts = Array.from({ length: share }, () => []); list.forEach((x, i) => parts[i % share].push(x[0]));
    const recs = (await Promise.all(parts.map(async (sigs) => {
      const p = await page.context().newPage(), got = []; open.push(p);
      if (size) await p.setViewportSize(size);
      await p.goto(page.url(), { waitUntil: 'domcontentloaded', timeout: 30000 }); await p.waitForLoadState('load', { timeout: 10000 }).catch(() => {});
      // A press that would leave the page stays here. The pop-ups the copy leaves out are not in the way.
      await p.route('**/*', (r) => (r.request().isNavigationRequest() && r.request().frame() === p.mainFrame() ? r.fulfill({ status: 204 }) : r.fallback()));
      await p.evaluate((css) => { const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st); }, OVERLAY_SELECTORS.flatMap((x) => [x, x + ' *']).join(',') + ',[data-preserve-promo],[data-preserve-promo] *{visibility:hidden!important;pointer-events:none!important}');
      await p.evaluate(async () => { const H = Math.min(document.documentElement.scrollHeight, 20000); for (let y = 0; y < H; y += innerHeight * 0.9) { scrollTo({ top: y, behavior: 'instant' }); await new Promise((r) => setTimeout(r, 120)); } });
      await p.evaluate(markPromos).catch(() => 0); await p.evaluate(TOOLS, [maxCards, PROPS]);
      await p.evaluate(() => { const T = window.__pvCC; T.L = T.cards(); for (const g of T.L) { const f = T.photo(g.card); g.own = f && T.path(f, g.card); g.words = T.words(g.card, g.P).map((e) => [T.path(e, g.card), e.tagName]); } });
      // (A cross-fade is taken to its end: a tab behind another is hardly ever drawn, so there it stood still and the colour
      // before was read as this one's. Burnside's phone page kept 2 of its 16 cards.)
      const read = (i) => p.evaluate((i) => { const T = window.__pvCC, g = T.L[i], f = T.photo(g.card); for (const m of T.photos(g.card)) if (m.loading === 'lazy') m.loading = 'eager'; for (const a of g.card.getAnimations({ subtree: true })) if (a instanceof CSSTransition && a.playState === 'running') a.finish(); return { busy: g.card.getAnimations({ subtree: true }).filter((a) => a instanceof CSSTransition && a.playState === 'running').length, u: T.address(f), at: f && T.path(f, g.card), look: g.cs.map(T.look), w: T.words(g.card, g.P).map((e) => [e.tagName, e.textContent]) }; }, i);
      const still = async (i, first) => { await sleep(first); let a = await read(i); for (const end = Date.now() + 2000; Date.now() < end;) { await sleep(150); const b = await read(i); if (!b.busy && JSON.stringify(a) === JSON.stringify(b) && b.u) { a = b; break; } a = b; } return a; };
      for (const sig of sigs) {
        if (Date.now() - t0 > budgetMs) { out.late = (out.late || 0) + 1; continue; }
        const i = await p.evaluate((sig) => window.__pvCC.L.findIndex((g) => g.sig === sig), sig); if (i < 0) continue;
        const stops = [], n = list.find((x) => x[0] === sig)[1]; let was = (await read(i)).u, alone = 0, press = 0;
        for (let k = 0; k < n; k++) {
          const at = await p.evaluate(async ([i, k]) => {
            const g = window.__pvCC.L[i], c = g.hit[k], spot = () => { const r = c.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
            if (!k) { g.card.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' }); await new Promise((r) => setTimeout(r, 350)); }
            let a = spot(); if (a[1] < 90 || a[1] > innerHeight - 60 || a[0] < 4 || a[0] > innerWidth - 4) { c.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' }); await new Promise((r) => setTimeout(r, 200)); a = spot(); }
            // The dot stands still, with nothing over it (photos above still load and push the page down; a loading sign passes).
            let at = null, last = null;
            for (let t = 0; t < 12; t++) { at = window.__pvCC.spot(c, g.cs[k]); if (at && last && Math.abs(at[0] - last[0]) < 1 && Math.abs(at[1] - last[1]) < 1) return at; last = at; await new Promise((r) => setTimeout(r, t < 2 ? 60 : 150)); if (t === 5) { c.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' }); last = null; } }
            return at;
          }, [i, k]);
          if (!at) break;
          let over = null, o = null;
          if (touch) await p.touchscreen.tap(...at);
          else { await p.mouse.move(...at, { steps: 2 }); over = (await still(i, 250)).u; await p.mouse.click(...at); const v = await still(i, 250); o = [v.u, v.at]; await p.mouse.move(1, 1); }
          let v = await still(i, 300); if (!v.u) break;
          // (The first touch can come before the theme listens: a dot that changed nothing is touched once more.)
          if (touch && k && v.u === was) { await p.touchscreen.tap(...at); v = await still(i, 300); if (!v.u) break; }
          if (v.u !== was) { if (!touch && over === v.u) alone++; else press++; } was = v.u; stops.push({ ...v, o });
        }
        if (stops.length !== n || new Set(stops.map((x) => x.u)).size < 2) continue;
        const g = await p.evaluate((i) => { const g = window.__pvCC.L[i]; return { words: g.words }; }, i), e = [];
        stops[0].look.forEach((L, c) => L.forEach((_, q) => { const v = stops.map((x) => x.look[c]?.[q]); if (v.every((x) => !x)) return;
          PROPS.forEach((prop, j) => { const w = v.map((x) => (x ? x[j] : prop === 'content' ? 'none' : null)); if (w.some((x) => x !== w[0])) e.push([c, Math.floor(q / 3), q % 3, prop, w]); }); }));
        const same = stops.every((x) => x.w.length === g.words.length && x.w.every((y, m) => y[0] === g.words[m][1]));
        const t = same ? g.words.map((w, m) => [w[0], stops.map((x) => x.w[m][1])]).filter(([, v]) => v.some((x) => x !== v[0])) : [];
        got.push({ sig, u: stops.map((x) => x.u), o: !touch && stops.every((x) => x.o[0]) ? stops.map((x) => x.o[0]) : null, h: alone > press, e, t });
      }
      return got;
    }))).flat();
    out.recorded = recs.filter(Boolean).length;
    out.kept = await page.evaluate(([recs, touch]) => {
      const T = window.__pvCC, by = new Map(recs.filter(Boolean).map((r) => [r.sig, r])); let n = 0;
      for (const g of T.cards()) {
        const r = by.get(g.sig), ph = T.photo(g.card) || T.photos(g.card).filter((i) => i.checkVisibility({ checkVisibilityCSS: true })).pop(); /* (or a card still waiting to fade in) */ if (!r || !ph || r.u.length !== g.cs.length) continue;
        const id = n++, put = (e, L) => L.forEach((u, k) => e.setAttribute('data-pv-ccsrc-' + k, u));
        put(ph, r.u); if (r.o && r.o.some((u, k) => u !== r.u[k])) for (const ov of T.photos(g.card)) if (ov !== ph && !ov.hasAttribute('data-pv-ccsrc-0')) put(ov, r.o);
        g.cs.forEach((c, k) => { c.setAttribute('data-pv-cck', `${id}:${k}`); T.parts(c).forEach((e, q) => { if (r.e.some((x) => x[0] === k && x[1] === q)) e.setAttribute('data-pv-ccj', `${id}:${k}:${q}`); }); });
        const t = []; r.t.forEach(([path, v], i) => { const e = T.at(g.card, path); if (e && !e.children.length) { e.setAttribute('data-pv-cct', `${id}:${i}`); t.push([i, v]); } });
        g.card.setAttribute('data-pv-cc', JSON.stringify({ id, ...(r.h && !touch ? { h: 1 } : {}), e: r.e, t }));
      }
      return n;
    }, [recs, touch]);
  } catch (e) { out.error = String(e.message).split('\n')[0].slice(0, 160); } finally { for (const p of open) await p.close().catch(() => {}); await page.evaluate(() => { delete window.__pvCC; }).catch(() => {}); }
  out.ms = Date.now() - t0;
  return out;
}

// The check's side, run on the live page and on the copy alike (check.mjs, gate.mjs): on up to three cards, a colour
// pressed, and does the photo change? PRESERVE_OFF=cardColoursCheck
export async function readCardColours(page, { touch = false, tries = 3 } = {}) {
  await page.evaluate(async () => { const H = Math.min(document.documentElement.scrollHeight, 20000); for (let y = 0; y < H; y += innerHeight * 0.9) { scrollTo({ top: y, behavior: 'instant' }); await new Promise((r) => setTimeout(r, 120)); } });
  await page.evaluate(TOOLS, [60, PROPS]); const out = [], url = page.url();
  const n = await page.evaluate(() => { const T = window.__pvCC, had = new Set(); T.L = T.cards().filter((g) => T.photo(g.card) && !had.has(g.sig) && had.add(g.sig)); return T.L.length; });
  for (let i = 0; i < n && out.length < tries; i++) {
    const sig = await page.evaluate((i) => window.__pvCC.L[i].sig, i); let changed = false, hit = false;
    for (const k of [1, 0]) {
      const at = await page.evaluate(async ([i, k]) => { const T = window.__pvCC, g = T.L[i], c = g.hit[k]; g.card.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' }); { const q = c.getBoundingClientRect(); if (q.top < 90 || q.bottom > innerHeight - 60) c.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' }); } await new Promise((r) => setTimeout(r, 400)); g.was = T.address(T.photo(g.card)); return T.spot(c, g.cs[k]); }, [i, k]);
      if (!at) break; hit = true;
      if (touch) await page.touchscreen.tap(...at); else { await page.mouse.move(...at, { steps: 2 }); await page.mouse.click(...at); await page.waitForTimeout(500); await page.mouse.move(1, 1); }
      // (The address's own file: the copy's and the live page's are never compared with each other.)
      for (let t = 0; t < 8 && !changed; t++) { await page.waitForTimeout(250); if (page.url() !== url) return out; changed = await page.evaluate((i) => { const T = window.__pvCC, g = T.L[i], u = T.address(T.photo(g.card)); return !!u && !!g.was && u !== g.was; }, i); }
      if (changed) break;
    }
    if (hit) out.push({ sig, changed });
  }
  return out;
}
// The cards whose colours change the photo on the live page and do nothing in the copy.
export const deadColours = (live, copy) => (Array.isArray(live) && Array.isArray(copy) ? live.filter((l) => l.changed && copy.some((c) => c.sig === l.sig && !c.changed)).map((l) => l.sig) : []);

// (On the window, before anything else that listens: a colour is not a control that "does nothing in this replica".)
export const CARD_COLOURS_SCRIPT = `<script id="preserve-card-colours">(function(){
var S={},P=['','::before','::after'];
function photos(c){return [].filter.call(c.querySelectorAll('img'),function(i){return i.hasAttribute('data-pv-ccsrc-0')})}
function show(c,r,k){photos(c).forEach(function(i){var u=i.getAttribute('data-pv-ccsrc-'+k);if(!u)return;if(i.parentElement.tagName==='PICTURE')[].forEach.call(i.parentElement.querySelectorAll('source'),function(s){s.remove()});i.removeAttribute('srcset');i.removeAttribute('sizes');i.src=u});
var t='';r.e.forEach(function(x){if(x[4][k]==null)return;t+='[data-pv-ccj="'+r.id+':'+x[0]+':'+x[1]+'"]'+P[x[2]]+'{'+x[3].replace(/[A-Z]/g,function(m){return '-'+m.toLowerCase()})+':'+x[4][k]+'!important}'});
if(!S[r.id]){S[r.id]=document.createElement('style');document.head.appendChild(S[r.id])}S[r.id].textContent=t;
r.t.forEach(function(x){var e=c.querySelector('[data-pv-cct="'+r.id+':'+x[0]+'"]');if(e)e.textContent=x[1][k]})}
function of(e){var d=e.target.closest&&e.target.closest('[data-pv-cck]'),c=d&&d.closest('[data-pv-cc]');if(!c)return null;try{return [c,JSON.parse(c.getAttribute('data-pv-cc')),+d.getAttribute('data-pv-cck').split(':')[1]]}catch(x){return null}}
window.addEventListener('click',function(e){var o=of(e);if(!o)return;e.preventDefault();e.stopPropagation();show(o[0],o[1],o[2])},true);
window.addEventListener('pointerover',function(e){var o=of(e);if(!o)return;if(o[1].h&&e.pointerType!=='touch')show(o[0],o[1],o[2]);if(o[0].pvCc)return;o[0].pvCc=1;photos(o[0]).forEach(function(i){for(var k=0,u;u=i.getAttribute('data-pv-ccsrc-'+k);k++)(new Image).src=u})},{passive:true});
[].forEach.call(document.querySelectorAll('[data-pv-cck]'),function(d){d.style.cursor='pointer'});
})();</script>`;
