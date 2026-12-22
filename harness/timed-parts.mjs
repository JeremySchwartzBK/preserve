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

// Inside these a player of ours, or the part's own kind, already moves things on a timer.
export const TP_SKIP = 'svg, video, iframe, canvas, .swiper, .swiper-container, .w-slider, .slick-slider, .splide, .flickity-enabled, .glide, .keen-slider, .owl-carousel, [data-pv-gal], [data-pv-swiper], [data-pv-scr], [data-pv-cycle], [data-pv-tick], [data-pv-lottie], [data-pv-htrack], [aria-roledescription="carousel"]';

export function timedPartsArm(skip) {
  if (window.__pvTP) return;
  const tp = window.__pvTP = { t0: performance.now(), seen: new Map(), skip };
  tp.mo = new MutationObserver((ms) => { for (const m of ms) { const e = m.target.nodeType === 1 ? m.target : m.target.parentElement; if (!e || e === document.body || e === document.documentElement || tp.seen.size > 400) continue; tp.seen.set(e, (tp.seen.get(e) || 0) + 1); } });
  tp.mo.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'], childList: true, characterData: true });
}

export async function timedParts(page, { quietMs = 8000, maxMs = 50000 } = {}) {
  return page.evaluate(async ([quietMs, maxMs, SKIP]) => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const tp = window.__pvTP;
    // Nothing changed twice since the page opened: no round to find.
    if (tp) { tp.mo.disconnect(); if (performance.now() - tp.t0 >= quietMs && ![...tp.seen.values()].some((n) => n >= 2)) return { found: 0, why: 'no change seen' }; }
    if (document.querySelector('html[data-pv-tparts]')) return { found: 0, why: 'already marked' };
    const cls = (e) => String(e.getAttribute('class') || '').trim().split(/\s+/).filter(Boolean).sort().join(' ');
    // Words count for a part that holds only words, and few of them: a line the code rewrites, not a feed.
    const wordy = (e) => e.children.length === 0 && (e.textContent || '').length <= 120;
    const ok = (e) => e && e.isConnected && e !== document.body && e !== document.documentElement && !e.closest(SKIP) && !e.closest('[data-pv-promo], script, style, noscript, head');
    // What each part was before its first change and after each one, by burst (changes less than 200 ms apart).
    const P = new Map(), bursts = [];   // part -> { c0, t0, ev: [[burst, c, t]] }
    let over = false;
    const note = (e, kind, old) => {
      if (!ok(e)) return; if (kind === 't' && !wordy(e)) return;
      let p = P.get(e); if (!p) { if (P.size >= 60) { over = true; return; } P.set(e, p = { c0: null, t0: null, ev: [] }); }
      const now = performance.now(); if (!bursts.length || now - bursts[bursts.length - 1][1] > 200) bursts.push([now, now]); else bursts[bursts.length - 1][1] = now;
      if (kind === 'c' && p.c0 === null && !p.ev.some((x) => x[1] !== null)) p.c0 = String(old || '').trim().split(/\s+/).filter(Boolean).sort().join(' ');
      if (kind === 't' && p.t0 === null && !p.ev.some((x) => x[2] !== null)) p.t0 = old == null ? null : String(old);
      const b = bursts.length - 1, last = p.ev[p.ev.length - 1], v = [b, kind === 'c' ? cls(e) : null, kind === 't' ? e.textContent : null];
      if (last && last[0] === b) { if (v[1] !== null) last[1] = v[1]; if (v[2] !== null) last[2] = v[2]; } else p.ev.push(v);
    };
    const mo = new MutationObserver((ms) => { for (const m of ms) {
      if (m.type === 'attributes') note(m.target, 'c', m.oldValue);
      else if (m.type === 'characterData') note(m.target.parentElement, 't', m.oldValue);
      else if (m.target.nodeType === 1) note(m.target, 't', [...m.removedNodes].length ? [...m.removedNodes].map((n) => n.textContent || '').join('') : null);
    } });
    mo.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'], attributeOldValue: true, childList: true, characterData: true, characterDataOldValue: true });
    // The page at each burst: every part's classes and words then. A part first seen later is read from what it was
    // before its first change.
    const at = (p, b, k) => { let v = k === 1 ? p.c0 : p.t0; for (const x of p.ev) { if (x[0] > b) break; if (x[k] !== null) v = x[k]; } return v; };
    // (A part that is something new every time, a clock or a counter, is no part of a round and is left out.)
    const parts = () => [...P].filter(([e, p]) => e.isConnected && p.ev.length && new Set(p.ev.map((x) => x[1] + '\u0001' + x[2])).size <= 9);
    const sig = (b) => parts().map(([, p]) => at(p, b, 1) + '\u0001' + at(p, b, 2)).join('\u0002');
    // The page's stops: the bursts that left it other than it was (a burst of something left out changes nothing).
    const stops = () => { const Q = []; for (let b = 0; b < bursts.length; b++) { const g = sig(b); if (!Q.length || Q[Q.length - 1][0] !== g) Q.push([g, b]); } return Q; };
    // Once round and two stops more, each the same as a round before (as classCycles reads the root).
    const round = () => { const Q = stops(), S = Q.map((x) => x[0]); if (S.length < 4) return null;
      for (let n = 2; n <= 8; n++) { const a = S.length - n - 2; if (a < 0) return null; if (new Set(S.slice(a, a + n)).size !== n) continue;
        if (S[a + n] === S[a] && S[a + n + 1] === S[a + 1]) return [n, a, Q.map((x) => x[1])]; }
      return null; };
    const t0 = performance.now(); let hit = null;
    while (performance.now() - t0 < maxMs && bursts.length < 120 && !over) {
      await sleep(250);
      if (!bursts.length && performance.now() - t0 > quietMs) break;
      // (A burst still going is left to finish before the round is read.)
      if (bursts.length && performance.now() - bursts[bursts.length - 1][1] > 300 && (hit = round())) break;
    }
    mo.disconnect();
    if (over) return { found: 0, why: 'too many parts change' };
    if (!hit) return { found: 0, why: bursts.length ? 'no round in ' + bursts.length + ' changes' : 'no change at rest' };
    const [n, a, B] = hit, dt = []; for (let i = a; i < a + n; i++) dt.push(Math.round((bursts[B[i + 1]][0] - bursts[B[i]][0]) / 50) * 50);
    if (dt.some((d) => d < 800 || d > 30000)) return { found: 0, why: 'stops of ' + dt.join(',') + ' ms' };
    // The stop the page is on now: the last one, counted from the round's first.
    const cur = (B.length - 1 - a) % n;
    let k = 0, words = 0;
    for (const [e, p] of parts()) {
      const C = [], T = []; for (let i = 0; i < n; i++) { C.push((at(p, B[a + i], 1) ?? cls(e)).split(' ').filter(Boolean)); T.push(at(p, B[a + i], 2)); }
      const all = new Set(C.flat()), v = [...all].filter((c) => !C.every((s) => s.includes(c)));
      const t = T.every((x) => x !== null) && new Set(T).size > 1 ? T : null;
      if (!v.length && !t) continue;
      e.setAttribute('data-pv-tp', JSON.stringify({ v, s: C.map((s) => s.filter((c) => v.includes(c))), ...(t ? { t } : {}) })); k++; if (t) words++;
    }
    if (!k) return { found: 0, why: 'nothing left to mark' };
    document.documentElement.setAttribute('data-pv-tparts', JSON.stringify({ n, dt, cur }));
    return { found: 1, stops: n, dt, parts: k, words, cur };
  }, [quietMs, maxMs, TP_SKIP]).catch((e) => ({ error: String(e.message).split('\n')[0] }));
}

// Where the parts of a recorded round show in the copy, in page coordinates: the live page is at whichever stop it has
// got to when it is photographed, so picture comparisons leave them out (check.mjs videoMask, resize.mjs), as they do
// a slideshow that plays by itself. Whether the copy goes round is for the motion check.
export const TIMED_PART_RECTS = () => document.documentElement.hasAttribute('data-pv-tparts') ? [...document.querySelectorAll('[data-pv-tp]')].map((e) => { const r = e.getBoundingClientRect(), w = document.documentElement.clientWidth;
  const x0 = Math.max(0, r.left), x1 = Math.min(w, r.right); return { x: x0 + scrollX, y: r.top + scrollY, w: x1 - x0, h: r.height }; }).filter((m) => m.w > 2 && m.h > 2) : [];

// Goes round as the site did: at each stop every marked part gets that stop's class names and words, and the root
// names the stop (data-pv-tps; none on the stop the page was saved on, whose look is the page's own). Starts from the
// saved stop. Stays put with reduced motion and while our own tools read the copy.
export const TPARTS_SCRIPT = `<script id="preserve-tparts">(function(){
var still=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
var root=document.documentElement,c;try{c=JSON.parse(root.getAttribute('data-pv-tparts'))}catch(x){return}
if(!c||!(c.n>1)||!c.dt)return;var P=[];[].forEach.call(document.querySelectorAll('[data-pv-tp]'),function(e){try{var p=JSON.parse(e.getAttribute('data-pv-tp'));if(p&&p.s&&p.s.length===c.n)P.push([e,p])}catch(x){}});
if(!P.length)return;var n=c.n,cur0=((c.cur|0)%n+n)%n,cur=cur0,t=null;
function set(k){cur=((k%n)+n)%n;P.forEach(function(q){var e=q[0],p=q[1];(p.v||[]).forEach(function(x){e.classList.toggle(x,p.s[cur].indexOf(x)>=0)});
if(p.t&&p.t[cur]!=null&&e.textContent!==p.t[cur])e.textContent=p.t[cur]});
if(cur===cur0)root.removeAttribute('data-pv-tps');else root.setAttribute('data-pv-tps',String(cur))}
function arm(){clearTimeout(t);if(still||window.__pvStill)return;t=setTimeout(function(){if(!document.hidden)set(cur+1);arm()},c.dt[cur]||c.dt[0]||5000)}
arm()})();</script>`;
