// What pointing at a part changes in the box AROUND it, or elsewhere in that box: "ul:has(li:hover)::after{display:
// block}". The hover pass of own-css.mjs reads the part, what is inside it and what follows it, and left these out:
// Dorina's header draws a line under the menu being pointed at, the copy had the line's place and width for every
// menu, and never showed it (Shopify, 2026-12-29). Runs in the page. Each such rule is written beside itself with an
// attribute of ours in place of ":hover"; the attribute goes on each part the rule asks for (and the boxes around it,
// as a pointer would), and what the rule sets that then differs is noted. Everything is put back.
// -> [{ x: part pointed at, box: nearest box holding both, sub: part that changes, ps: '' | '::after' ..., d: [[name, value, important]] }], by data-pz
export function hasHoverRead({ maxParts = 160, maxMs = 8000 } = {}) {
  const t0 = performance.now(), A = 'data-pv-hh', out = [], put = [], todo = [];
  const pz = (e) => (e && e.getAttribute ? e.getAttribute('data-pz') : null);
  const split = (s) => { const o = []; let d = 0, c = ''; for (const ch of s) { if (ch === '(' || ch === '[') d++; else if (ch === ')' || ch === ']') d--; if (ch === ',' && !d) { o.push(c.trim()); c = ''; } else c += ch; } if (c.trim()) o.push(c.trim()); return o; };
  const quiet = document.createElement('style'); quiet.textContent = '*,*::before,*::after{transition:none!important}'; document.documentElement.append(quiet);
  try {
    const walk = (holder) => {
      const R = holder.cssRules;
      for (let i = 0; i < R.length; i++) {
        const r = R[i];
        if (r.media && !matchMedia(r.media.mediaText).matches) continue;
        if (!r.selectorText) { if (r.cssRules) walk(r); continue; }
        if (!/:has\(/.test(r.selectorText) || !/:hover/.test(r.selectorText) || !r.style || !r.style.length) continue;
        for (const q of split(r.selectorText)) {
          const at = q.indexOf(':has('); if (at < 0) continue;
          let d = 0, end = at + 4; for (; end < q.length; end++) { if (q[end] === '(') d++; else if (q[end] === ')' && !--d) break; }
          const inner = q.slice(at + 5, end), rest = q.slice(0, at) + q.slice(end + 1);
          if (!/:hover/.test(inner) || /:hover|:has\(/.test(rest) || /:not\([^)]*:hover/.test(inner)) continue;
          const ps = (rest.match(/::?(before|after|marker|placeholder)\s*$/) || [])[1];
          const put2 = q.replace(/:hover/g, `[${A}]`);
          let n; try { n = holder.insertRule(`${put2}{${r.style.cssText}}`, i + 1); } catch { continue; }
          put.push([holder, R[n]]); i++;
          // The box, and the parts in it that the rule would have pointed at: every compound that names the hover.
          const box = (q.slice(0, at) || '*').trim(), whom = [];
          for (const a of split(inner)) {
            // ("li:is([aria-expanded=true], :hover)": the part itself, whichever of the list it answers to.)
            const s = a.replace(/:(is|where)\(([^()]*(?:\([^()]*\)[^()]*)*)\)/g, (m, k, l) => (/:hover/.test(l) ? '' : m));
            const cut = /:hover/.test(s) ? s.slice(0, s.indexOf(':hover')) : s;
            whom.push(cut.trim().replace(/^[>+~]\s*/, '').replace(/([>+~]|\s)$/, '$1*') || '*');
          }
          todo.push({ box: /[\s>+~]$/.test(box) ? box + '*' : box, whom, sub: put2.replace(/::?(before|after|marker|placeholder)\s*$/, '').trim(), ps: ps ? '::' + ps : '', style: r.style });
        }
      }
    };
    for (const sh of document.styleSheets) { try { walk(sh); } catch {} }
    const parts = new Map(); let seen = 0;
    for (const w of todo) {
      let boxes = []; try { boxes = [...document.querySelectorAll(w.box)]; } catch { continue; }
      for (const b of boxes.slice(0, 60)) for (const s of w.whom) { let L = []; try { L = [...b.querySelectorAll(s)]; } catch {}
        // (Any part at all, "*": only the box's own children, else a page's every element would be tried.)
        if (s === '*') L = [...b.children];
        for (const x of L) if (pz(x)) { if (!parts.has(x)) parts.set(x, new Set()); parts.get(x).add(w); } }
    }
    const look = (e, w) => { const c = getComputedStyle(e, w.ps || null); return [...w.style].map((p) => c.getPropertyValue(p)); };
    for (const [x, ws] of parts) {
      if (seen++ >= maxParts || performance.now() - t0 > maxMs) break;
      const up = []; for (let e = x; e && e.nodeType === 1; e = e.parentElement) up.push(e);
      for (const e of up) e.setAttribute(A, '');
      const hits = []; for (const w of ws) { let S = []; try { S = [...document.querySelectorAll(w.sub)]; } catch {} for (const e of S.slice(0, 30)) if (pz(e) && e !== x && !x.contains(e)) hits.push([e, w, look(e, w)]); }
      for (const e of up) e.removeAttribute(A);
      for (const [e, w, on] of hits) {
        const off = look(e, w), d = [];
        // (Not a custom property: our rules hold plain values, and what reads it is read with the opened menu.)
        [...w.style].forEach((p, i) => { if (!p.startsWith('--') && on[i] !== off[i]) { const v = w.style.getPropertyValue(p); d.push([p, !v || /var\(/.test(v) ? on[i] : v, w.style.getPropertyPriority(p) === 'important']); } });
        if (!d.length) continue;
        let box = e; while (box && !box.contains(x)) box = box.parentElement; if (!pz(box)) continue;
        out.push({ x: +pz(x), box: +pz(box), sub: +pz(e), ps: w.ps, d });
      }
    }
  } finally {
    for (const [h, r] of put.reverse()) { const k = [...h.cssRules].indexOf(r); if (k >= 0) h.deleteRule(k); }
    quiet.remove();
  }
  return out;
}
