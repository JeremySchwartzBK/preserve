// Parts of a page that the site's own code changes on a timer, round and round: a hero whose word and picture change
// every few seconds, each by a class put on one part and taken off another and by new words written into a line.
// BetterPet's first screen (Webflow, 2026-12-22): every 4 s the code moves "is-active" along four pictures, four
// backdrops and four glows and writes "Work", "Play", "Stay", "Travel" into the headline; that code is dropped, so the
// copy stood on whichever stop the capture caught. capture.mjs classCycles does the same for a class on the page's
// root; this is the round where the classes sit on parts inside the page.
//
// timedPartsArm counts class and wording changes from early on, so a page that never repeats one costs nothing here.
// timedParts then watches the page at rest until the changes have gone once round and begun again the same way, and
// marks each part (data-pv-tp: the class names that vary, the names on at each stop, and the words at each stop where
// they change) and the root (data-pv-tparts: how many stops, how long each lasts, the stop the page was saved on).
// build.mjs adds TPARTS_SCRIPT, which goes round the same way and names the stop on the root (data-pv-tps) for our own
// stylesheet's rules (own-css.mjs writes each stop's look). Nothing here knows a platform: only what the page does.
//
// A picture whose file the code changes belongs to the round too. AEO Conf's first screen (Webflow, 2026-12-22) fades
// between four photos through two pictures: every 5 s the code gives the hidden one the next photo (src and alt) and
// moves "is-active" to it. By classes alone that round is two stops long and the copy went between two photos, or,
// with the classes back where they began, showed one for good. The part carries each photo's address
// (data-pv-tpsrc-0, -1, ...: export-static.mjs points them at the saved files) and, in data-pv-tp, which photo and
// which alt text it has at each stop.

import { ruleOff } from './rules.mjs';

// Inside these a player of ours, or the part's own kind, already moves things on a timer.
export const TP_SKIP = 'svg, video, iframe, canvas, .swiper, .swiper-container, .w-slider, .slick-slider, .splide, .flickity-enabled, .glide, .keen-slider, .owl-carousel, [data-pv-gal], [data-pv-swiper], [data-pv-scr], [data-pv-cycle], [data-pv-tick], [data-pv-lottie], [data-pv-htrack], [aria-roledescription="carousel"]';

export function timedPartsArm(skip) {
  if (window.__pvTP) return;
  const tp = window.__pvTP = { t0: performance.now(), seen: new Map(), skip };
  tp.mo = new MutationObserver((ms) => { for (const m of ms) { const e = m.target.nodeType === 1 ? m.target : m.target.parentElement; if (!e || e === document.body || e === document.documentElement || tp.seen.size > 400) continue; tp.seen.set(e, (tp.seen.get(e) || 0) + 1); } });
  tp.mo.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class', 'src', 'alt'], childList: true, characterData: true });
}

export async function timedParts(page, { quietMs = 8000, maxMs = 50000, moreMs = 40000, several = !ruleOff('timedRounds'), long = !ruleOff('timedLongRounds'), tabPlaces = !ruleOff('timedTabPlaces'), fills = ruleOff('timedFills') ? false : ruleOff('timedFillScale') ? 1 : true, rests = !ruleOff('timedRests') } = {}) {
  return page.evaluate(async ([quietMs, maxMs, SKIP, several, moreMs, long, tabPlaces, fills, rests]) => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const tp = window.__pvTP;
    // Nothing changed twice since the page opened: no round to find.
    // Sets of tabs further down the page are looked at too (see below), so their being there keeps the watch on.
    const tabLists = () => (tabPlaces ? [...document.querySelectorAll('[role="tablist"]')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 40 && r.height > 20 && e.querySelectorAll('[role="tab"]').length >= 2 && !e.closest(SKIP) && !e.closest('header, nav, [data-pv-promo]'); }).slice(0, 3) : []);
    if (tp) { tp.mo.disconnect(); if (performance.now() - tp.t0 >= quietMs && ![...tp.seen.values()].some((n) => n >= 2) && !tabLists().length) return { found: 0, why: 'no change seen' }; }
    if (document.querySelector('html[data-pv-tparts]')) return { found: 0, why: 'already marked' };
    const cls = (e) => String(e.getAttribute('class') || '').trim().split(/\s+/).filter(Boolean).sort().join(' ');
    // Words count for a part that holds only words, and few of them: a line the code rewrites, not a feed.
    const wordy = (e) => e.children.length === 0 && (e.textContent || '').length <= 120;
    const ok = (e) => e && e.isConnected && e !== document.body && e !== document.documentElement && !e.closest(SKIP) && !e.closest('[data-pv-promo], script, style, noscript, head');
    // What each part was before its first change and after each one, by burst (changes less than 200 ms apart).
    const P = new Map(), bursts = [];   // part -> { c0, t0, a0, ev: [[burst, c, t, picture]] }
    // A picture's file and alt text count where the picture has one file (no srcset, no <picture> around it).
    const plain = (e) => e.tagName === 'IMG' && !e.hasAttribute('srcset') && !e.closest('picture');
    const abs = (u) => { try { return u ? new URL(u, document.baseURI).href : ''; } catch { return ''; } };
    const pic = (e) => JSON.stringify([abs(e.getAttribute('src')), e.getAttribute('alt')]);
    // (What it was before its first change: each of the two as it was before that one first changed.)
    const pic0 = (e, p) => JSON.stringify(['src' in p.a0 ? abs(p.a0.src) : abs(e.getAttribute('src')), 'alt' in p.a0 ? p.a0.alt : e.getAttribute('alt')]);
    let over = false;
    // Whether a part is shown, as its own style attribute says (display): a slideshow library that shows one slide at a
    // time by writing display on each (Foundation's Orbit on B1 Bank's hero, 2026-12-23: the copy stood on the slide
    // the capture caught). Only a change of it counts; the rest of what the code writes there is motion.
    const disp = (css) => { const d = document.createElement('div').style; d.cssText = css || ''; return d.display; };
    const note = (e, kind, old, attr) => {
      if (!ok(e)) return; if (kind === 't' && !wordy(e)) return; if (kind === 'p' && !plain(e)) return;
      if (kind === 'd') { const q = P.get(e), was = q && (q.d0 !== null || q.ev.some((x) => x[4] != null)) ? at(q, Infinity, 4) : disp(old); if (was === e.style.display) return; }
      let p = P.get(e); if (!p) { if (P.size >= 60) { over = true; return; } P.set(e, p = { c0: null, t0: null, a0: {}, d0: null, ev: [] }); }
      if (kind === 'd' && p.d0 === null && !p.ev.some((x) => x[4] != null)) p.d0 = disp(old);
      if (kind === 'p' && !(attr in p.a0)) p.a0[attr] = old;
      const now = performance.now(); if (!bursts.length || now - bursts[bursts.length - 1][1] > 200) bursts.push([now, now]); else bursts[bursts.length - 1][1] = now;
      if (kind === 'c' && p.c0 === null && !p.ev.some((x) => x[1] !== null)) p.c0 = String(old || '').trim().split(/\s+/).filter(Boolean).sort().join(' ');
      if (kind === 't' && p.t0 === null && !p.ev.some((x) => x[2] !== null)) p.t0 = old == null ? null : String(old);
      const b = bursts.length - 1, last = p.ev[p.ev.length - 1], v = [b, kind === 'c' ? cls(e) : null, kind === 't' ? e.textContent : null, kind === 'p' ? pic(e) : null, kind === 'd' ? e.style.display : null, now];
      if (last && last[0] === b) { for (const k of [1, 2, 3, 4]) if (v[k] !== null) last[k] = v[k]; } else p.ev.push(v);
    };
    // A line that fills while a stop lasts: the code writes its width (or height) frame by frame from empty to full,
    // on the tab that is current, for as long as that tab stays (Uptut's five tabs, each with a thin line that takes
    // the stop's six seconds to cross; the copy went from tab to tab with every line standing as it was saved, and
    // was held as standing still there; redo round, 2026-12-25). Each such size written is noted with its time, as a
    // share of the box the part sits in; read once the round is known (fillsOf below). PRESERVE_OFF=timedFills
    const F = new Map();   // part -> { width: [[t, share]], height: [...] }
    const fillNote = (e) => {
      if (!fills || !ok(e) || (!F.has(e) && F.size >= 40)) return; const par = e.parentElement; if (!par) return;
      // (A line drawn at full size and scaled along its length, the other way such a line is made: mwcivil.com's
      // tabs, 2026-12-26. Read as a share the same way; 'sx'. PRESERVE_OFF=timedFillScale)
      for (const pr of fills === 1 ? ['width', 'height'] : ['width', 'height', 'sx']) {
        const v = pr === 'sx' ? e.style.transform : e.style[pr]; if (!v) continue; let x = null;
        if (pr === 'sx') { const m = /scale(?:X|3d)?\(\s*(-?[\d.]+)(?:\s*,\s*(-?[\d.]+))?/.exec(v); if (!m || (m[2] != null && Math.abs(+m[2] - 1) > 0.01)) continue; x = +m[1] * 100; }
        else if (/^-?[\d.]+%$/.test(v)) x = parseFloat(v); else if (/^-?[\d.]+px$/.test(v)) { const w = pr === 'width' ? par.clientWidth : par.clientHeight; if (w > 0) x = parseFloat(v) / w * 100; }
        if (x === null || !isFinite(x)) continue;
        let f = F.get(e); if (!f) F.set(e, f = { width: [], height: [], sx: [] });
        const L = f[pr], last = L[L.length - 1], now = performance.now();
        if (last && Math.abs(last[1] - x) < 0.05) continue;
        // (One reading in 80 ms while it grows; a step back is always kept.)
        if (last && x > last[1] && now - last[0] < 80) { last[2] = x; continue; }
        if (L.length < 3000) L.push([now, x]);
      }
    };
    // What the code writes on a part itself to open or close it at each stop: the panel of a set of tabs that steps by
    // itself, opened by a height written on it (auto on the tab that is current, 0px on the others) while the class
    // names only light the heading (mwcivil.com, fourth Webflow clean test, 2026-12-26: the copy's highlight and photo
    // went from tab to tab while the first tab's panel stayed open under them). Every part whose style is written is
    // read four times a second for its own height and opacity; once the round is known, what each stood at late in
    // each stop is kept where it is one of a few plain values (restsOf in mark below). PRESERVE_OFF=timedRests
    const RS = new Set(), samples = [];
    const mo = new MutationObserver((ms) => { for (const m of ms) {
      if (rests && m.type === 'attributes' && m.attributeName === 'style' && RS.size < 150 && ok(m.target)) RS.add(m.target);
      if (m.type === 'attributes' && m.attributeName === 'style') fillNote(m.target);
      if (m.type === 'attributes') note(m.target, m.attributeName === 'class' ? 'c' : m.attributeName === 'style' ? 'd' : 'p', m.oldValue, m.attributeName);
      else if (m.type === 'characterData') note(m.target.parentElement, 't', m.oldValue);
      else if (m.target.nodeType === 1) note(m.target, 't', [...m.removedNodes].length ? [...m.removedNodes].map((n) => n.textContent || '').join('') : null);
    } });
    mo.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class', 'src', 'alt', 'style'], attributeOldValue: true, childList: true, characterData: true, characterDataOldValue: true });
    // The page at each burst: every part's classes and words then. A part first seen later is read from what it was
    // before its first change.
    const at = (p, b, k, e) => { let v = k === 1 ? p.c0 : k === 2 ? p.t0 : k === 4 ? p.d0 : Object.keys(p.a0).length ? pic0(e, p) : null; for (const x of p.ev) { if (x[0] > b) break; if (x[k] !== null) v = x[k]; } return v; };
    // (A part that is something new every time, a clock or a counter, is no part of a round and is left out.)
    const parts = () => [...P].filter(([e, p]) => e.isConnected && p.ev.length && new Set(p.ev.map((x) => x[1] + '\u0001' + x[2] + '\u0001' + x[3] + '\u0001' + x[4])).size <= 9);
    // (G: the parts of one round, where the page has more than one; none: every part.)
    const partsOf = (G) => (G ? parts().filter(([e]) => G.has(e)) : parts());
    const sig = (b, L) => L.map(([e, p]) => at(p, b, 1) + '\u0001' + at(p, b, 2) + '\u0001' + at(p, b, 3, e) + '\u0001' + at(p, b, 4)).join('\u0002');
    // The page's stops: the bursts that left it other than it was (a burst of something left out changes nothing).
    const stops = (G) => { const L = partsOf(G), Q = []; if (!L.length) return Q; const g0 = G ? sig(-1, L) : null;
      // (For one place's parts the first stop is the first burst that changed them, not the page's first burst.)
      for (let b = 0; b < bursts.length; b++) { const g = sig(b, L); if (!Q.length ? g !== g0 : Q[Q.length - 1][0] !== g) Q.push([g, b]); } return Q; };
    // When a burst began: for one place's parts, when the first of them changed in it (two clocks' changes can fall
    // into one burst).
    const when = (b, G) => { if (!G) return bursts[b][0]; let t = Infinity; for (const e of G) { const p = P.get(e); if (p) for (const x of p.ev) if (x[0] === b && x[5] < t) t = x[5]; } return t === Infinity ? bursts[b][0] : t; };
    // Once round and two stops more, each the same as a round before (as classCycles reads the root).
    const round = (G) => { const Q = stops(G), S = Q.map((x) => x[0]); if (S.length < 4) return null;
      // (Up to sixteen stops: a line of six phrases that each leave in two steps, "is-out" and then off, is a round of
      // twelve, and Nivoda's hero words stood still in every copy: "no round in 34 changes"; custom-built sites, round 9,
      // 2026-12-25. PRESERVE_OFF=timedLongRounds keeps eight.)
      for (let n = 2; n <= (long ? 16 : 8); n++) { const a = S.length - n - 2; if (a < 0) return null; if (new Set(S.slice(a, a + n)).size !== n) continue;
        if (S[a + n] === S[a] && S[a + n + 1] === S[a + 1]) return [n, a, Q.map((x) => x[1])]; }
      return null; };
    // Two rounds on one page, each on its own clock (My Ubiquity, Webflow round f5, 2026-12-23: the first screen
    // changes its picture every 5 s and a list further down opens its next item every 10 s). Taken together they are
    // one round of a minute or more that never comes back the same within the watch, so nothing was kept and the copy
    // stood still in both places. Where the page as a whole shows no round, its parts are taken by the place they sit
    // in (each child of the smallest part that holds them all) and each place is read for a round of its own.
    // PRESERVE_OFF=timedRounds
    const groups = () => { const L = parts().map((x) => x[0]); if (!several || L.length < 2) return [];
      let lca = L[0].parentElement; while (lca && !L.every((e) => lca.contains(e))) lca = lca.parentElement; if (!lca) return [];
      const M = new Map(); for (const e of L) { let k = e; while (k.parentElement && k.parentElement !== lca) k = k.parentElement; if (k.parentElement !== lca) return []; if (!M.has(k)) M.set(k, new Set()); M.get(k).add(e); }
      return M.size >= 2 && M.size <= 6 ? [...M.values()] : []; };
    const span = (h) => bursts[h[2][h[1] + h[0]]][0] - bursts[h[2][h[1]]][0];
    const fits = (H, R) => R.every((r) => { const q = span(H) / Math.max(1, span(r)); return q > 0.9 && Math.abs(q - Math.round(q)) < 0.06 * Math.max(1, Math.round(q)); });
    let t0 = performance.now(), hit = null, multi = null, more = 0, place = 0;
    const watch = async () => {
    while (performance.now() - t0 < maxMs + more && bursts.length < 120 && !over) {
      await sleep(250);
      if (RS.size && samples.length < 800) samples.push([performance.now(), new Map([...RS].map((e) => [e, [e.style.height, e.style.opacity]]))]);
      if (!bursts.length && performance.now() - t0 > quietMs) break;
      if (place && bursts.length < 2 && performance.now() - t0 > quietMs * 2) break;
      // (A burst still going is left to finish before the round is read.)
      if (!(bursts.length && performance.now() - bursts[bursts.length - 1][1] > 300)) continue;
      const H = round(), G = groups();
      if (!G.length) { if ((hit = H)) break; continue; }
      const R = G.map((g) => round(g));
      // Every place has its round. They are one round where the page's is a whole number of each of theirs (a place
      // may go round twice while another goes once); otherwise what looked like the page's round was two clocks
      // falling together for a moment.
      if (R.every(Boolean)) { if (H && fits(H, R)) hit = H; else multi = G.map((g, i) => [g, R[i]]); break; }
      // One place has its round and another is still on its way round: a while longer for that one.
      if (R.some(Boolean)) more = moreMs;
    }
    };
    await watch();
    // A set of tabs that moves on by itself while it is in the window, and only then: nothing changes at the top of
    // the page, where the watch is kept, so the copy stood on whichever tab the capture happened to catch, and that tab
    // differed between the two layouts (Uptut, Webflow, a tool that steps through five tabs every six seconds once the
    // set is in view; the phone copy was saved on tab 3 with the live page on tab 1; redo round, 2026-12-25). Where the
    // page at rest shows no change, each set of tabs (the page's own role names; up to three) is brought to the middle
    // of the window and watched the same way; what the scroll itself set off is left out. PRESERVE_OFF=timedTabPlaces
    const y0 = scrollY;
    if (!bursts.length && !over) for (const e of tabLists()) {
      const r = e.getBoundingClientRect(); scrollTo({ top: Math.max(0, r.top + scrollY - Math.max(0, innerHeight - r.height) / 2), behavior: 'instant' });
      await sleep(1200); P.clear(); F.clear(); samples.length = 0; bursts.length = 0; over = false; hit = multi = null; more = 0; place = 1; t0 = performance.now();
      await watch();
      if (hit || multi || round()) break;
      P.clear(); bursts.length = 0; over = false;
    }
    mo.disconnect();
    if (place) scrollTo({ top: y0, behavior: 'instant' });
    if (over) return { found: 0, why: 'too many parts change' };
    if (!hit && !multi) { const H = round(), some = groups().map((g) => [g, round(g)]).filter((x) => x[1]);
      if (H && (!some.length || fits(H, some.map((x) => x[1])))) hit = H; else if (some.length) multi = some; else hit = H; }
    if (!hit && !multi) return { found: 0, why: bursts.length ? 'no round in ' + bursts.length + ' changes' : 'no change at rest' };
    // One round's parts marked: its number on each part (g) where it is not the first.
    const mark = (hit, G, gi) => {
    let [n, a, B] = hit, dt = []; for (let i = a; i < a + n; i++) dt.push(Math.round((when(B[i + 1], G) - when(B[i], G)) / 50) * 50);
    // A stop of a moment between two long ones is the change itself under way (B1 Bank's slides: half a second of
    // both shown as one fades over the other, then ten seconds of one): its time goes to the stop it leads to, and the
    // round is the long stops. Taken only where every long stop has one before it at most.
    let cur2 = null;
    if (dt.some((d) => d < 800) && dt.some((d) => d >= 800)) {
      const keep = []; for (let i = 0; i < n; i++) if (dt[i] >= 800) keep.push(i);
      const short = (i) => dt[(i + n) % n] < 800;
      // (No two short stops in a row, and at least two long ones.)
      if (keep.length >= 2 && !dt.some((d, i) => d < 800 && short(i + 1))) {
        const curI = (B.length - 1 - a) % n, want = short(curI) ? (curI + 1) % n : curI;
        cur2 = keep.indexOf(want);
        dt = keep.map((i) => dt[i] + (short(i - 1) ? dt[(i - 1 + n) % n] : 0));
        B = keep.map((i) => B[a + i]); a = 0; n = keep.length;
      }
    }
    if (dt.some((d) => d < 800 || d > 30000)) return { why: 'stops of ' + dt.join(',') + ' ms' };
    // The stop the page is on now: the last one, counted from the round's first.
    const cur = cur2 != null && cur2 >= 0 ? cur2 : (B.length - 1 - a) % n;
    let k = 0, words = 0, pictures = 0;
    for (const [e, p] of partsOf(G)) {
      const C = [], T = [], A = [], D = []; for (let i = 0; i < n; i++) { C.push((at(p, B[a + i], 1) ?? cls(e)).split(' ').filter(Boolean)); T.push(at(p, B[a + i], 2)); A.push(at(p, B[a + i], 3, e)); D.push(at(p, B[a + i], 4)); }
      const d = D.every((x) => x !== null) && new Set(D).size > 1 ? D : null;
      const all = new Set(C.flat()), v = [...all].filter((c) => !C.every((s) => s.includes(c)));
      const t = T.every((x) => x !== null) && new Set(T).size > 1 ? T : null;
      // The photos it goes through, each address once, and which one it has at each stop.
      let ph = null;
      if (A.every((x) => x !== null) && new Set(A).size > 1 && plain(e)) {
        const L = A.map((x) => JSON.parse(x)), U = [...new Set(L.map((x) => x[0]))];
        if (U.length <= 8 && U.every((u) => /^https?:/.test(u))) { ph = { p: L.map((x) => U.indexOf(x[0])), al: L.map((x) => x[1]) }; U.forEach((u, j) => e.setAttribute('data-pv-tpsrc-' + j, u)); }
      }
      if (!v.length && !t && !ph && !d) continue;
      e.setAttribute('data-pv-tp', JSON.stringify({ v, s: C.map((s) => s.filter((c) => v.includes(c))), ...(t ? { t } : {}), ...(ph || {}), ...(d ? { d } : {}), ...(gi ? { g: gi } : {}) })); k++; if (t) words++; if (ph) pictures++;
    }
    if (!k) return { why: 'nothing left to mark' };
    // The lines that fill during one stop of this round (see fillNote): inside the smallest part that holds the
    // round's parts, growing through one stop for at least half of it and by half the box or more, and standing at
    // every other stop. Each carries its stop, the share it runs from and to, and the share it stands at on each stop.
    let filled = 0;
    if (B[a + n] !== undefined) {
      const L = partsOf(G).map((x) => x[0]).filter((e) => e.hasAttribute('data-pv-tp')); let lca = L[0] && L[0].parentElement; while (lca && !L.every((e) => lca.contains(e))) lca = lca.parentElement;
      const T = []; for (let i = 0; i <= n; i++) T.push(when(B[a + i], G));
      for (const [e, f] of F) {
        if (!e.isConnected || !lca || !lca.contains(e) || e.hasAttribute('data-pv-tpf')) continue;
        for (const pr of ['width', 'height', 'sx']) {
          const S = f[pr]; if (S.length < 6) continue;
          const grow = [], rest = [];
          for (let i = 0; i < n; i++) {
            const Q = S.filter((x) => x[0] >= T[i] - 30 && x[0] < T[i + 1] - 30), end = (x) => (x[2] != null ? x[2] : x[1]);
            // (The first reading of a stop may be the line put back to empty.)
            let j = 0; while (j < Q.length - 1 && Q[j + 1][1] < Q[j][1]) j++;
            const R = Q.slice(j), up = R.length >= 4 && R.every((x, m) => !m || x[1] >= R[m - 1][1] - 0.5);
            if (up && end(R[R.length - 1]) - R[0][1] >= 50 && R[R.length - 1][0] - R[0][0] >= 0.5 * (T[i + 1] - T[i])) grow.push([i, R[0][1], end(R[R.length - 1])]);
            // (A line that runs back to empty over the start of the next stop only fell there and then stood.)
            else if (R.length > 2) { grow.length = 0; grow.push(null, null); break; }
            const before = S.filter((x) => x[0] < T[i + 1] - 30); rest.push(before.length ? +end(before[before.length - 1]).toFixed(1) : null);
          }
          if (grow.length !== 1 || !grow[0]) continue;
          const [k2, a2, b2] = grow[0]; rest[k2] = a2 < 2 ? 0 : +a2.toFixed(1);
          // (A stop from before the line was first written: as it stood a round later.)
          for (let m = 0; m < 2 * n; m++) { const i = (k2 + 1 + m) % n; if (rest[i] === null) rest[i] = rest[(i - 1 + n) % n]; }
          e.setAttribute('data-pv-tpf', JSON.stringify({ k: k2, pr, a: a2 < 2 ? 0 : +a2.toFixed(1), b: b2 > 98 ? 100 : +b2.toFixed(1), r: rest, ...(gi ? { g: gi } : {}) })); filled++; break;
        }
      }
    }
    // The heights and opacities written on parts inside the round's holder, as each stood late in each stop: kept for
    // a part where every stop has a plain value (height auto, 0px or none; opacity none or a number of two places at
    // most, so not one caught half way), they are not all the same, and the round's first stop stood the same a round
    // later where that was seen.
    let rested = 0;
    if (rests && samples.length && B[a + n] !== undefined) {
      const L = partsOf(G).map((x) => x[0]).filter((e) => e.hasAttribute('data-pv-tp')); let lca = L[0] && L[0].parentElement; while (lca && !L.every((e) => lca.contains(e))) lca = lca.parentElement;
      const T = []; for (let i = 0; i <= n + 1; i++) T.push(B[a + i] !== undefined ? when(B[a + i], G) : null);
      const lastAt = (e, t) => { let v = null; for (const [ts, M] of samples) { if (ts >= t - 30) break; if (M.has(e)) v = M.get(e); } return v; };
      const plainV = [(x) => /^(|auto|0(px)?)$/.test(x), (x) => /^(|0|1|0?\.\d{1,2})$/.test(x)];
      for (const e of RS) {
        if (!e.isConnected || !lca || !lca.contains(e) || e.hasAttribute('data-pv-tpr') || e.hasAttribute('data-pv-tpf') || rested >= 40) continue;
        const V = []; for (let i = 0; i < n; i++) V.push(lastAt(e, T[i + 1]));
        if (V.some((x) => !x)) continue;
        const again = T[n + 1] != null ? lastAt(e, T[n + 1]) : null, o = {};
        ['h', 'o'].forEach((key, j) => { const S = V.map((x) => x[j]); if (new Set(S).size < 2 || !S.every(plainV[j]) || (again && again[j] !== S[0])) return; o[key] = S; });
        if (!o.h && !o.o) continue;
        e.setAttribute('data-pv-tpr', JSON.stringify({ ...o, ...(gi ? { g: gi } : {}) })); rested++;
      }
    }
    return { n, dt, cur, parts: k, words, pictures, ...(filled ? { fills: filled } : {}), ...(rested ? { rests: rested } : {}) };
    };
    const done = []; let why = null;
    for (const [G, h] of hit ? [[null, hit]] : multi) { const r = mark(h, G, done.length); if (r.n) done.push(r); else why = why || r.why; }
    if (!done.length) return { found: 0, why };
    const head = done[0], rest = done.slice(1).map((r) => ({ n: r.n, dt: r.dt, cur: r.cur }));
    document.documentElement.setAttribute('data-pv-tparts', JSON.stringify({ n: head.n, dt: head.dt, cur: head.cur, ...(rest.length ? { more: rest } : {}) }));
    return { ...(place ? { place: 'tabs' } : {}), found: done.length, stops: head.n, dt: head.dt, parts: done.reduce((t, r) => t + r.parts, 0), words: done.reduce((t, r) => t + r.words, 0), pictures: done.reduce((t, r) => t + r.pictures, 0), ...(done.some((r) => r.fills) ? { fills: done.reduce((t, r) => t + (r.fills || 0), 0) } : {}), ...(done.some((r) => r.rests) ? { rests: done.reduce((t, r) => t + (r.rests || 0), 0) } : {}), cur: head.cur, ...(why ? { left: why } : {}), ...(rest.length ? { rounds: done.map((r) => ({ stops: r.n, dt: r.dt, parts: r.parts })) } : {}) };
  }, [quietMs, maxMs, TP_SKIP, several, moreMs, long, tabPlaces, fills, rests]).catch((e) => ({ error: String(e.message).split('\n')[0] }));
}

// Where the parts of a recorded round show in the copy, in page coordinates: the live page is at whichever stop it has
// got to when it is photographed, so picture comparisons leave them out (check.mjs videoMask, resize.mjs), as they do
// a slideshow that plays by itself. Whether the copy goes round is for the motion check.
export const TIMED_PART_RECTS = () => document.documentElement.hasAttribute('data-pv-tparts') ? [...document.querySelectorAll('[data-pv-tp]')].map((e) => { const r = e.getBoundingClientRect(), w = document.documentElement.clientWidth;
  const x0 = Math.max(0, r.left), x1 = Math.min(w, r.right); return { x: x0 + scrollX, y: r.top + scrollY, w: x1 - x0, h: r.height }; }).filter((m) => m.w > 2 && m.h > 2) : [];

// Goes round as the site did: at each stop every marked part gets that stop's class names and words, and the root
// names the stop (data-pv-tps; none on the stop the page was saved on, whose look is the page's own). A picture gets
// that stop's photo and alt text, and the next stop's photo is fetched a stop ahead so that it is there to fade in.
// Starts from the saved stop. Stays put with reduced motion and while our own tools read the copy.
// A part of the round that is lit at one stop only and can be pressed (a tab, a button, a link, or drawn with the
// pointer hand) takes the round to its stop at a press, and the clock starts again from there: tabs that step by
// themselves still answer a press. mwcivil.com's three service rows step every few seconds and open at a press;
// the press recorder met them mid-round, and the first row did nothing in the copy (Webflow clean test,
// 2026-12-26). Only where two or more such parts name different stops. window.__pvNoTpPress switches it off.
// A page with more than one round (data-pv-tparts.more; each part says which with g) gets a clock for each, and the
// root names each round's stop on its own attribute (data-pv-tps1 for the second round, and so on).
export const TPARTS_SCRIPT = `<script id="preserve-tparts">(function(){
var still=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
var root=document.documentElement,c0;try{c0=JSON.parse(root.getAttribute('data-pv-tparts'))}catch(x){return}
if(!c0)return;var A=[];[].forEach.call(document.querySelectorAll('[data-pv-tp]'),function(e){try{var p=JSON.parse(e.getAttribute('data-pv-tp'));if(p&&p.s)A.push([e,p])}catch(x){}});
function run(c,g){if(!c||!(c.n>1)||!c.dt)return;var P=A.filter(function(q){return (q[1].g|0)===g&&q[1].s.length===c.n});
if(!P.length)return;var n=c.n,cur0=((c.cur|0)%n+n)%n,cur=cur0,t=null,got={},name='data-pv-tps'+(g||'');
var F=[];if(!window.__pvNoTpFill)[].forEach.call(document.querySelectorAll('[data-pv-tpf]'),function(e){try{var f=JSON.parse(e.getAttribute('data-pv-tpf'));if(f&&f.r&&f.r.length===n&&(f.g|0)===g&&(f.pr==='width'||f.pr==='height'||f.pr==='sx'))F.push([e,f,null])}catch(x){}});
function fill(){F.forEach(function(q){var e=q[0],f=q[1];if(q[2]){try{q[2].cancel()}catch(x){}q[2]=null}if(f.pr==='sx'){e.style.transformOrigin='0% 50%';if(f.r[cur]!=null)e.style.transform='scaleX('+f.r[cur]/100+')'}else if(f.r[cur]!=null)e.style[f.pr]=f.r[cur]+'%';
if(f.k===cur&&e.animate){var a={},b={};if(f.pr==='sx'){a.transform='scaleX('+f.a/100+')';b.transform='scaleX('+f.b/100+')'}else{a[f.pr]=f.a+'%';b[f.pr]=f.b+'%'}try{q[2]=e.animate([a,b],{duration:+c.dt[cur]||+c.dt[0]||5e3,easing:'linear',fill:'forwards'})}catch(x){}}})}
var R=[];if(!window.__pvNoTpRest)[].forEach.call(document.querySelectorAll('[data-pv-tpr]'),function(e){try{var r=JSON.parse(e.getAttribute('data-pv-tpr'));if(r&&(r.g|0)===g&&((r.h&&r.h.length===n)||(r.o&&r.o.length===n)))R.push([e,r])}catch(x){}});
function rest(){R.forEach(function(q){var e=q[0],r=q[1];if(r.h&&r.h.length===n)e.style.height=r.h[cur];if(r.o&&r.o.length===n)e.style.opacity=r.o[cur]})}
function src(e,p,k){return p.p[k]==null?null:e.getAttribute('data-pv-tpsrc-'+p.p[k])}
function ahead(){var k=(cur+1)%n;P.forEach(function(q){if(q[1].p){var u=src(q[0],q[1],k);if(u&&!got[u]){got[u]=1;(new Image).src=u}}})}
function set(k){cur=((k%n)+n)%n;P.forEach(function(q){var e=q[0],p=q[1];(p.v||[]).forEach(function(x){e.classList.toggle(x,p.s[cur].indexOf(x)>=0)});
if(p.t&&p.t[cur]!=null&&e.textContent!==p.t[cur])e.textContent=p.t[cur];
if(p.d&&p.d[cur]!=null)e.style.display=p.d[cur];
if(p.p){var u=src(e,p,cur);if(u&&e.getAttribute('src')!==u)e.setAttribute('src',u);if(p.al){if(p.al[cur]==null)e.removeAttribute('alt');else if(e.getAttribute('alt')!==p.al[cur])e.setAttribute('alt',p.al[cur])}}});
if(cur===cur0)root.removeAttribute(name);else root.setAttribute(name,String(cur));rest();fill()}
function arm(){clearTimeout(t);if(still||window.__pvStill)return;ahead();t=setTimeout(function(){if(!document.hidden)set(cur+1);arm()},c.dt[cur]||c.dt[0]||5000)}
if(!window.__pvNoTpPress){var T=[];P.forEach(function(q){var e=q[0],p=q[1],on=[];for(var k=0;k<n;k++)if((p.s[k]||[]).length)on.push(k);
if(on.length===1&&(e.matches('[role=tab],button,a,[aria-controls]')||getComputedStyle(e).cursor==='pointer'))T.push([e,on[0]])});
var seen={},kinds=0;T.forEach(function(x){if(!seen[x[1]]){seen[x[1]]=1;kinds++}});
if(kinds>=2)T.forEach(function(x){x[0].addEventListener('click',function(){if(cur!==x[1]){set(x[1])}arm()})})}
(window.__pvTpR=window.__pvTpR||[]).push({n:n,parts:P.map(function(q){return q[0]}),step:function(d){set(cur+d);arm()}});
rest();if(!still&&!window.__pvStill)fill();arm()}
run(c0,0);(c0.more||[]).forEach(function(c,i){run(c,i+1)})})();</script>`;
