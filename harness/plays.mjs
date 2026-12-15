// A box that plays a little show by rewriting itself (flora.ai's hero, 2026-12-14: four prompts typed and deleted
// one after the other, about 24.5 s a round; with each the picture card changes, by an attribute switched on two
// parts, and a reply is typed with small app icons put in one by one, then taken out). The site's code is dropped, so
// the copy showed one frozen moment. The scene recorder leaves a box that adds and removes elements, the swap
// recorder one that changes texts where they stand; a film of it would be soft, and this is text.
//
// Found by what the box does, whatever built it: swaps() hands over the boxes it left for changing in place. Each is
// watched until everything it does comes round again (every change met by the same change one period later, for two
// periods). One period is then kept as what it is made of:
// - texts written where they stand: each part's text with its times;
// - attributes and class names switched, and elements put in and taken out: each as a recorded state of the kind a
//   hover or a press opens (script#preserve-acts-data, interact.mjs; k:'p', g the box, iv the stretches of the
//   period it is on), the elements back in the page, hidden, so every later step treats them as part of the page and
//   our stylesheet writes each state's look;
// - written styles: each part's style with its times.
// One more entry (k:'P') holds the period and the timelines; build.mjs ACT_SCRIPT plays the lot on one clock. The
// box is then replaced by a copy of itself, which the site's code no longer reaches.
// Left as they are, and named in the report: a box with a film, a frame, a drawing or a stepping set in it, one
// whose doings do not repeat within the watch, and one with too much to keep.
import { sleep } from './lib.mjs';

export async function plays(page, { watchMs = 66000, maxBoxes = 2, budgetMs = 150000, maxPeriod = 31000 } = {}) {
  const t00 = Date.now(), out = { boxes: 0, kept: 0, plays: [], left: [] };
  out.boxes = await page.evaluate(() => { const L = [...document.querySelectorAll('[data-preserve-playbox]')]; L.forEach((e, i) => e.setAttribute('data-preserve-playbox', String(i))); return L.length; }).catch(() => 0);
  if (!out.boxes) return out;
  const y0 = await page.evaluate(() => scrollY).catch(() => 0);
  await page.mouse.move(2, 300).catch(() => {});
  for (let i = 0; i < out.boxes && out.kept < maxBoxes; i++) {
    if (Date.now() - t00 > budgetMs) { out.left.push({ why: 'out of time' }); break; }
    const sel = `[data-preserve-playbox="${i}"]`;
    const start = await page.evaluate(([sel, maxPeriod]) => {
      const g = document.querySelector(sel); if (!g) return null;
      const r = g.getBoundingClientRect(), at = { y: Math.round(r.top + scrollY), h: Math.round(r.height) };
      if (g.querySelector('canvas,video,iframe,[data-pv-cycle],[data-pv-scene],[data-pv-tick]')) return { ...at, why: 'holds a film, a frame, a drawing or another recorder’s part' };
      scrollTo(0, Math.max(0, r.top + scrollY - Math.max(0, (innerHeight - r.height) / 2)));
      const W = window.__pvPl = { g, t0: performance.now(), ev: [], nodes: new Map(), txt: new Map(), attr: new Map(), sty: new Map(), late: 0 };
      const isEl = (n) => n.nodeType === 1 && !/^(SCRIPT|STYLE|LINK)$/.test(n.tagName);
      W.path = (e) => { const a = []; for (let p = e; p !== g; p = p.parentElement) { if (!p || !p.parentElement) return null; a.push([].indexOf.call(p.parentElement.children, p)); } return a.reverse().join('.'); };
      W.dtext = (e) => { let s = ''; for (const n of e.childNodes) if (n.nodeType === 3) s += n.data; return s; };
      // Where a part sits among its holder's elements: after how many in all (ix), and after how many that stay (px).
      const place = (prev) => { let ix = 0, px = 0; for (let n = prev; n; n = n.previousSibling) if (isEl(n)) { ix++; if (!W.nodes.has(n)) px++; } return { ix, px }; };
      // Put in a moment ago (it, or what holds it)? What is done to it then is the making of it, not a change.
      const fresh = (e, t) => { for (let a = e; a && a !== g; a = a.parentElement) { const o = W.nodes.get(a); if (o) { const l = o.iv[o.iv.length - 1]; return l[1] === undefined && l[0] >= 0 && t - l[0] < 120; } } return false; };
      // A part's own texts, as the pieces that lie before, between and after the elements it always holds (those
      // that come and go are not counted: in the copy they stay in the page, hidden).
      W.gaps = (e) => { const G = ['']; for (const n of e.childNodes) { if (n.nodeType === 3) G[G.length - 1] += n.data; else if (n.nodeType === 1 && !W.nodes.has(n)) G.push(''); } return G; };
      const text = (e, t) => {
        if (!e || !(e === g || g.contains(e))) return;
        let o = W.txt.get(e); if (!o) { o = { e, L: [] }; W.txt.set(e, o); }
        const v = W.gaps(e), key = v.join('\u0001'), l = o.L.length ? o.L[o.L.length - 1][2] : undefined;
        if (key !== l) { o.L.push([t, v, key]); W.ev.push([t, 'x|' + W.path(e) + '|' + key]); }
      };
      W.mo = new MutationObserver((ms) => { const t = performance.now() - W.t0; for (const m of ms) {
        if (m.type === 'childList') {
          let txt = false;
          for (const n of m.removedNodes) {
            if (!isEl(n)) { if (n.nodeType === 3) txt = true; continue; }
            let o = W.nodes.get(n); if (!o) { o = { n, parent: m.target, next: m.nextSibling, iv: [[-1, undefined]], ...place(m.previousSibling) }; W.nodes.set(n, o); }
            const l = o.iv[o.iv.length - 1]; if (l[1] === undefined) l[1] = t;
            o.sig = n.tagName + '.' + (n.getAttribute('class') || '') + '|' + (n.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 200) + '|' + [...(n.matches('img,source') ? [n] : []), ...n.querySelectorAll('img,source')].map((x) => x.getAttribute('src') || x.getAttribute('srcset') || '').join(',');
            W.ev.push([t, 'r|' + W.path(m.target) + '|' + n.tagName + '.' + (n.getAttribute('class') || '')]);
          }
          for (const n of m.addedNodes) {
            if (!isEl(n)) { if (n.nodeType === 3) txt = true; continue; }
            let o = W.nodes.get(n); if (o) o.iv.push([t, undefined]); else { o = { n, parent: m.target, next: m.nextSibling, iv: [[t, undefined]] }; W.nodes.set(n, o); Object.assign(o, place(n.previousSibling)); }
            W.ev.push([t, 'a|' + W.path(m.target) + '|' + n.tagName + '.' + (n.getAttribute('class') || '')]);
          }
          if (txt && m.target.nodeType === 1 && !fresh(m.target, t)) text(m.target, t);
        } else if (m.type === 'characterData') {
          const e = m.target.parentElement; if (!e || fresh(e, t)) continue;
          text(e, t);
        } else {
          const e = m.target, a = m.attributeName, v = e.getAttribute(a);
          if (v === m.oldValue || /^data-(pv|preserve)/.test(a) || !(e === g || g.contains(e))) continue;
          if (fresh(e, t)) continue;
          if (a === 'style') { let L = W.sty.get(e); if (!L) { L = [[-1, m.oldValue || '']]; W.sty.set(e, L); } if (L[L.length - 1][1] !== (v || '')) { L.push([t, v || '']); const l = W.lastS; if (!(l && l[0] === e && t - l[1] < 300)) W.ev.push([t, 's|' + W.path(e)]); W.lastS = [e, t]; } continue; }
          let A = W.attr.get(e); if (!A) { A = {}; W.attr.set(e, A); }
          const o = (A[a] ||= { v0: m.oldValue, L: [] }); o.L.push([t, v]);
          W.ev.push([t, 'A|' + W.path(e) + '|' + a + '=' + v]);
        }
      } });
      W.mo.observe(g, { subtree: true, childList: true, characterData: true, characterDataOldValue: true, attributes: true, attributeOldValue: true });
      // When does everything it does come round again? Every change must be met by the same change one period on,
      // through two whole periods. The periods tried are the gaps between two showings of a change that is seldom made.
      W.period = () => {
        const E = W.ev, now = performance.now() - W.t0; if (E.length < 8) return { T: 0, n: E.length };
        const by = new Map(); for (const [t, h] of E) { let L = by.get(h); if (!L) by.set(h, L = []); L.push(t); }
        const rare = [...by.values()].filter((L) => L.length >= 2).sort((a, b) => a.length - b.length).slice(0, 6);
        const cand = []; for (const L of rare) for (let a = 0; a < L.length; a++) for (let b = a + 1; b < L.length && b < a + 4; b++) { const d = L[b] - L[a]; if (d >= 1500 && d <= maxPeriod) cand.push(d); }
        cand.sort((a, b) => a - b); const C = []; for (const d of cand) { const l = C[C.length - 1]; if (l && d - l[0] / l[1] < 200) { l[0] += d; l[1]++; } else C.push([d, 1]); }
        const first = E[0][0], met = (t, h, T) => (by.get(h) || []).some((x) => Math.abs(x - (t + T)) <= 260);
        for (const [sum, n] of C) {
          const T = sum / n; if (now - first < 2 * T) continue;
          const fw = E.filter(([t]) => t <= now - T - 320), bw = E.filter(([t]) => t >= first + T + 320);
          if (fw.length < 6 || fw.filter(([t, h]) => met(t, h, T)).length < fw.length * 0.97 || bw.filter(([t, h]) => met(t, h, -T)).length < bw.length * 0.97) continue;
          return { T, n: E.length };
        }
        return { T: 0, n: E.length, cands: C.length, watched: Math.round(now - first) };
      };
      return at;
    }, [sel, maxPeriod]).catch(() => null);
    if (!start) continue;
    if (start.why) { out.left.push(start); continue; }
    let per = null; const w0 = Date.now();
    while (Date.now() - w0 < watchMs) {
      await sleep(Date.now() - w0 < 6000 ? 6000 : 2000);
      per = await page.evaluate(() => window.__pvPl.period()).catch(() => null);
      if (!per || per.T) break;
      if (per.n < 8 && Date.now() - w0 > 14000) break;
      if (per.n > 9000) break;
    }
    const res = await page.evaluate(([per]) => {
      const W = window.__pvPl, g = W.g, why = (w) => { W.mo.disconnect(); return { why: w, changes: W.ev.length, ...(per && !per.T ? { watched: per.watched } : {}) }; };
      if (!per || !per.T) return why(per && per.n < 8 ? 'nothing repeats (it had stopped)' : per && per.n > 9000 ? 'too much to keep' : 'no repeat found');
      // One period, ending now: what the page shows this instant is the start, and what was done through the last
      // period is what will be done from here.
      const T = Math.round(per.T), now = performance.now() - W.t0, a0 = now - T, sh = (t) => Math.max(0, Math.min(T, Math.round(t - a0)));
      W.mo.disconnect();
      const inG = (e) => e === g || (e.isConnected && g.contains(e));
      const at = (L, v0, t) => { let v = v0; for (const x of L) { if (x[0] <= t) v = x[1]; else break; } return v; };
      // Elements put in or taken out: the stretches of the period each was in the page. The same part made anew each
      // time round (same place, same content) is one part.
      const tr = [];
      for (const o of W.nodes.values()) {
        const iv = []; for (const [a, b] of o.iv) { const s = Math.max(a, a0), e = Math.min(b === undefined ? now : b, now); if (e - s > 30) iv.push([sh(s), sh(e)]); }
        if (!iv.length) continue;
        tr.push({ o, iv, key: W.path(o.parent) + '|' + o.ix + '|' + (o.sig || (o.n.tagName + '.' + (o.n.getAttribute('class') || '') + '|' + (o.n.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 200) + '|' + [...(o.n.matches('img,source') ? [o.n] : []), ...o.n.querySelectorAll('img,source')].map((x) => x.getAttribute('src') || x.getAttribute('srcset') || '').join(','))) });
      }
      const roles = [];
      for (const x of tr.sort((a, b) => a.iv[0][0] - b.iv[0][0])) {
        const r = roles.find((r) => r.key === x.key && !r.iv.some(([a, b]) => x.iv.some(([c, d]) => c < b - 20 && d > a + 20)));
        if (r) { r.iv.push(...x.iv); r.iv.sort((a, b) => a[0] - b[0]); if (inG(x.o.n)) r.o = x.o; } else roles.push({ key: x.key, iv: x.iv.slice(), o: x.o });
      }
      for (const r of roles) { const m = []; for (const v of r.iv) { const l = m[m.length - 1]; if (l && v[0] - l[1] < 60) l[1] = Math.max(l[1], v[1]); else m.push(v.slice()); } r.iv = m; }
      const parts = roles.filter((r) => !(r.iv.length === 1 && r.iv[0][0] <= 30 && r.iv[0][1] >= T - 30));
      if (parts.some((r) => !inG(r.o.n) && !inG(r.o.parent))) return { why: 'a part’s place is gone', changes: W.ev.length };
      if (parts.length > 120) return { why: 'too many parts', changes: W.ev.length };
      // Each back in the page where it stood.
      // (Before the element that stays which it stood before, and among themselves in the order they stood in:
      // those showing together then read in the right order, the others being hidden.)
      const stay = new Map();
      for (const r of parts) { const p = r.o.parent; if (!stay.has(p)) stay.set(p, [...p.children].filter((c) => !W.nodes.has(c) && !/^(SCRIPT|STYLE|LINK)$/.test(c.tagName))); }
      for (const r of parts.slice().sort((a, b) => a.o.ix - b.o.ix)) r.o.parent.insertBefore(r.o.n, stay.get(r.o.parent)[r.o.px] || null);
      let N = 0; for (const e of document.querySelectorAll('[data-pv-at]')) { const v = +e.getAttribute('data-pv-at'); if (v >= N) N = v + 1; }
      if (window.__pvActs && window.__pvActs.n > N) N = window.__pvActs.n;
      const id = (e) => { if (!e.hasAttribute('data-pv-at')) e.setAttribute('data-pv-at', String(N++)); return e.getAttribute('data-pv-at'); };
      const box = id(g), groups = new Map(), grp = (iv) => { const k = JSON.stringify(iv); let a = groups.get(k); if (!a) { a = { k: 'p', g: box, iv, t: [], ch: {}, add: [], u: {} }; groups.set(k, a); } return a; };
      for (const r of parts) grp(r.iv).add.push(id(r.o.n));
      // Attributes and class names switched on parts that stay: each value other than the one showing now is a state.
      let lost = 0;
      for (const [e, A] of W.attr) {
        if (!inG(e)) { lost++; continue; }
        for (const a in A) {
          const o = A[a], L = o.L.filter(([t]) => t > a0); if (!L.length) continue;
          const rest = e.getAttribute(a), seq = [[0, at(o.L, o.v0, a0)], ...L.map(([t, v]) => [sh(t), v])], by = new Map();
          seq.forEach(([t, v], k) => { const end = k + 1 < seq.length ? seq[k + 1][0] : T; if (v === rest || end - t < 20) return; const s = v === null ? '\u0000' : v; if (!by.has(s)) by.set(s, []); const I = by.get(s), l = I[I.length - 1]; if (l && t - l[1] < 20) l[1] = end; else I.push([t, end]); });
          for (const [s, iv] of by) {
            const v = s === '\u0000' ? null : s, c = (grp(iv).ch[id(e)] ||= {});
            if (a === 'class') { const A0 = new Set((rest || '').split(/\s+/).filter(Boolean)), B = new Set((v || '').split(/\s+/).filter(Boolean)); c.c = [[...B].filter((x) => !A0.has(x)), [...A0].filter((x) => !B.has(x))]; }
            else (c.a ||= {})[a] = [rest, v];
          }
        }
      }
      // Texts written where they stand, and written styles, with their times.
      const X = {}, S = {};
      for (const o of W.txt.values()) {
        if (!inG(o.e)) { lost++; continue; }
        const L = o.L.filter(([t]) => t > a0); if (!L.length) continue;
        const own = W.nodes.get(o.e), from = own && own.iv[own.iv.length - 1][0] > a0 ? own.iv[own.iv.length - 1][0] : a0;
        const v0 = at(o.L, W.gaps(o.e), from);
        let f = [[sh(from), v0], ...L.map(([t, v]) => [sh(t), v])]; f = f.filter((x, k) => k === 0 || x[1].join('\u0001') !== f[k - 1][1].join('\u0001'));
        // (one piece only, as most are: kept as the text itself)
        if (f.length > 1) X[id(o.e)] = { f: f.map(([t, v]) => [t, v.length === 1 ? v[0] : v]) };
      }
      const short = (v) => v.replace(/-?\d+\.\d{3,}/g, (m) => String(+(+m).toFixed(2)));
      for (const [e, L0] of W.sty) {
        if (!inG(e)) { lost++; continue; }
        const L = L0.filter(([t]) => t > a0); if (!L.length) continue;
        let f = [[0, at(L0, '', a0)], ...L.map(([t, v]) => [sh(t), v])].map(([t, v]) => [t, short(v)]);
        let kept = -1e9; f = f.filter((x, k) => { if (k === 0 || k === f.length - 1 || f[k + 1][0] - x[0] > 70 || x[0] - kept >= 40) { kept = x[0]; return true; } return false; });
        if (f.length > 400) { const st = Math.ceil(f.length / 400); f = f.filter((_, k) => k % st === 0 || k === f.length - 1); }
        if (f.length > 1) S[id(e)] = f;
      }
      const acts = [...groups.values()].filter((a) => a.add.length || Object.keys(a.ch).length);
      if (!acts.length && !Object.keys(X).length && !Object.keys(S).length) return { why: 'nothing to keep', changes: W.ev.length };
      const head = { k: 'P', g: box, T, x: X, s: S, t: [], ch: {}, u: {} }, size = JSON.stringify([head, acts]).length;
      if (acts.length > 60 || size > 300000) {
        for (const r of parts) if (!r.iv.some(([a, b]) => b >= T - 30)) r.o.n.remove();
        return { why: 'too much to keep', states: acts.length, size, changes: W.ev.length };
      }
      // What the play drives is the play's: an entrance kept for one of its parts by an earlier step (the reply line
      // fading in, taken for something that shows as the page is scrolled) would hold the part unseen until then.
      const mine = new Set([...acts.flatMap((a) => [...a.add, ...Object.keys(a.ch)]), ...Object.keys(X), ...Object.keys(S)]);
      for (const i of mine) { const e = g.querySelector(`[data-pv-at="${i}"]`); if (!e) continue; for (let p = e; p && p !== g; p = p.parentElement) p.removeAttribute('data-pv-reveal'); e.querySelectorAll('[data-pv-reveal]').forEach((x) => x.removeAttribute('data-pv-reveal')); }
      // Parts that come and go wait hidden; those showing at the start are opened by our script as it starts.
      for (const r of parts) { const e = r.o.n; e.setAttribute('data-pv-hide', e.style.getPropertyValue('display') + (e.style.getPropertyPriority('display') ? '!' : '')); e.style.setProperty('display', 'none', 'important'); }
      if (window.__pvActs) window.__pvActs.n = N;
      g.removeAttribute('data-preserve-playbox'); g.setAttribute('data-pv-play', '1'); const c = g.cloneNode(true); g.replaceWith(c);
      let el = document.getElementById('preserve-acts-data');
      if (!el) { el = document.createElement('script'); el.type = 'application/x-preserve-acts'; el.id = 'preserve-acts-data'; document.body.appendChild(el); }
      let D = []; try { D = JSON.parse(el.textContent || '[]'); } catch {}
      el.textContent = JSON.stringify(D.concat([head], acts));
      return { T, states: acts.length, parts: parts.length, texts: Object.keys(X).length, styles: Object.keys(S).length, size, lost, changes: W.ev.length };
    }, [per]).catch((e) => ({ why: 'error: ' + String(e.message).split('\n')[0] }));
    if (process.env.PV_DEBUG_TM) console.log('plays', i, JSON.stringify(res));
    if (res && res.T) { out.kept++; out.plays.push({ y: start.y, h: start.h, ...res }); } else if (res) out.left.push({ y: start.y, h: start.h, ...res });
  }
  await page.evaluate((y) => { document.querySelectorAll('[data-preserve-playbox]').forEach((e) => e.removeAttribute('data-preserve-playbox')); delete window.__pvPl; scrollTo(0, y); }, y0).catch(() => {});
  await sleep(300);
  return out;
}
