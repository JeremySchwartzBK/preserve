// Parts that shift as the pointer comes near (flora.ai's hero, 2026-12-14: thirteen small app icons each lean away
// from the pointer when it is within about 180 px, by a script writing two values on the icon that its style reads;
// the script is dropped, so in the copy they sat still). Found by what the page does, whatever built it: the pointer
// is swept over each screen and the parts whose written style or class names change with it, and not by themselves,
// are looked at one by one. For each, the pointer is put at rings of spots around the part and its look read at
// every spot (its transform, its place, its opacity: whatever the browser works out, so a value the style reads from
// a custom property is kept as what it comes to). A part whose look changes step by step with how near the pointer
// is, and is back at rest once the pointer is far, is kept: the part's data-pv-pf is its number in
// script#preserve-pf-data, which holds the rings, the look at each spot and the look at rest. Our stand-in
// (POINTER_FIELD_SCRIPT, below) then gives the part the look for wherever the pointer is, between the spots kept.
// The part's own transition, kept by our stylesheet, eases it as on the live page; where the site's code did the
// easing itself, ours does.
// Desktop only: phones have no pointer. Left alone: a hover effect, which interact.mjs does. (A part that answers the
// pointer from far off is read out to the window's edges, see pointerFarParts below.)
import { sleep } from './lib.mjs';
import { ruleOff } from './rules.mjs';

const RINGS = [5, 12, 28, 48, 72, 100, 135, 175, 225, 285], ANGLES = 8;
const FAR_RINGS = [30, 90, 180, 300, 450, 620, 800, 990, 1180, 1380];

export async function pointerFields(page, { maxScreens = 12, maxParts = 16, budgetMs = 100000 } = {}) {
  const t00 = Date.now(), out = { seen: 0, kept: 0, parts: [], left: [] };
  // (parts the site eases slowly take longer to read: a page that has them gets up to two minutes more)
  let more = 0, farMore = 0;
  const settle = !ruleOff('pointerSettle'), wide = !ruleOff('pointerWideParts'), slow = !ruleOff('pointerSlowEase'), farOn = !ruleOff('pointerFarParts');
  const { H, vw, vh } = await page.evaluate(() => ({ H: Math.max(document.body.scrollHeight, document.documentElement.scrollHeight), vw: innerWidth, vh: innerHeight }));
  await page.evaluate((any) => {
    const W = window.__pvPf = { base: new Map(), move: new Map(), ph: '', any };
    // (Moving by itself: restyled while the pointer is parked. With pointerFarParts, three times or more on the
    // screens looked at: the last touch of a glide that had all but ended is not a part moving by itself.)
    W.self = (e) => (W.base.get(e) || 0) >= (W.any ? 3 : 1);
    W.mo = new MutationObserver((ms) => { const M = W[W.ph]; for (const m of ms) { if ((W.any || W.move.has(m.target)) && !W.self(m.target)) W.last = performance.now(); if (M) M.set(m.target, (M.get(m.target) || 0) + 1); } });
    W.mo.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['style', 'class'] });
  }, farOn);
  // The sweep: with the pointer away, what changes by itself; then what changes as it crosses the screen.
  for (let y = 0, s = 0; y < H && s < maxScreens; y += vh, s++) {
    await page.evaluate((y) => scrollTo(0, y), y); await page.mouse.move(3, 3); await sleep(250);
    // A part the site's own code glides back to rest once the pointer has left it (a block that swings with the
    // pointer and takes most of a second to settle) was still on its way when the next screen was looked at "with the
    // pointer away", counted as moving by itself, and never recorded: a template's five such blocks all sat still in
    // the copy (Jeremy's review of spot check 4, 2026-12-24, gap row 291). Before that look the page is given until
    // none of the parts the pointer has moved so far has been restyled for 150 ms, three seconds at most (a part
    // already known to move by itself is not waited for). PRESERVE_OFF=pointerSettle
    // (A part that answers the pointer from far off starts gliding as soon as the pointer is parked for a new screen,
    // before the pointer was ever seen to move it: with pointerFarParts the wait is for every part not yet known to
    // move by itself, five seconds at most.)
    if (settle) await page.evaluate(() => new Promise((f) => { const W = window.__pvPf, t0 = performance.now(); const go = () => { const now = performance.now(); if (now - (W.last || 0) > 150 || now - t0 > (W.any ? 5000 : 3000)) f(); else setTimeout(go, 50); }; go(); })).catch(() => {});
    await page.evaluate(() => { window.__pvPf.ph = 'base'; }); await sleep(300);
    await page.evaluate(() => { window.__pvPf.ph = 'move'; });
    for (let i = 0; i < 10; i++) { await page.mouse.move(Math.round(vw * (0.08 + 0.84 * ((i * 0.37) % 1))), Math.round(vh * (0.1 + 0.8 * (i / 9))), { steps: 3 }); await sleep(20); }
    await page.evaluate(() => { window.__pvPf.ph = ''; });
  }
  await page.mouse.move(3, 3);
  out.seen = await page.evaluate((maxParts) => {
    const W = window.__pvPf; W.mo.disconnect(); let k = 0;
    const L = [...W.move.entries()].filter(([e, n]) => n >= 3 && !W.self(e) && e.isConnected && !e.closest('[data-pv-pointer],[data-pv-tick],[data-pv-scene],[data-pv-cycle]') && e !== document.body && e !== document.documentElement).map(([e]) => e);
    // The innermost ones: a holder restyled along with what it holds is not the part.
    const C = [];
    for (const e of L) { if (L.some((o) => o !== e && e.contains(o))) continue; const r = e.getBoundingClientRect(); if (r.width < 4 || r.height < 4 || r.width > innerWidth * 0.6) continue; C.push(e); }
    // The sweep passes near only some of a set of like parts: the others of the same kind (same tag and class
    // names, same holder's holder) are looked at too.
    for (const e of C.slice()) { const cls = e.getAttribute('class'); if (!cls || !cls.trim()) continue; const box = (e.parentElement && e.parentElement.parentElement) || e.parentElement || document.body;
      for (const o of box.getElementsByTagName(e.tagName)) if (o.getAttribute('class') === cls && !C.includes(o) && C.length < maxParts * 2) { const r = o.getBoundingClientRect(); if (r.width >= 4 && r.height >= 4) C.push(o); } }
    for (const e of C) if (k < maxParts * 2) e.setAttribute('data-preserve-pf', String(k++));
    const st = document.createElement('style'); st.id = 'preserve-pf-hold'; st.textContent = '[data-preserve-pf],[data-preserve-pf] *{transition:none!important}'; document.head.appendChild(st);
    // A look as numbers: the transform's six, the place's two, and so on; null where it is of a kind not kept.
    W.read = (e) => { const cs = getComputedStyle(e), o = {};
      const t = cs.transform; if (t === 'none') o.transform = [1, 0, 0, 1, 0, 0]; else { const m = /^matrix\(([^)]+)\)$/.exec(t); o.transform = m ? m[1].split(',').map(Number) : null; }
      const tl = cs.translate; if (!tl || tl === 'none') o.translate = [0, 0]; else { const m = /^(-?[\d.e-]+)px(?:\s+(-?[\d.e-]+)px)?$/.exec(tl); o.translate = m ? [+m[1], +(m[2] || 0)] : null; }
      o.opacity = [+cs.opacity];
      const sc = cs.scale; if (!sc || sc === 'none') o.scale = [1, 1]; else { const p = sc.split(/\s+/).map(Number); o.scale = p.length <= 2 && p.every(isFinite) ? [p[0], p.length > 1 ? p[1] : p[0]] : null; }
      const ro = cs.rotate; if (!ro || ro === 'none') o.rotate = [0]; else { const m = /^(-?[\d.e-]+)deg$/.exec(ro); o.rotate = m ? [+m[1]] : null; }
      return o; };
    W.frames = (n) => new Promise((f) => { const go = () => (n-- > 0 ? requestAnimationFrame(go) : f()); go(); });
    return k;
  }, maxParts).catch(() => 0);
  const data = [];
  const far = async () => { await page.mouse.move(3, 3); };
  // (parts that answer the pointer from far off take the longest to read: they are looked at after all the others,
  // four of them at most, each with a minute of its own)
  const order = Array.from({ length: out.seen }, (_, j) => j), later = new Set(); let fars = 0;
  for (let oi = 0; oi < order.length && data.length < maxParts; oi++) {
    const i = order[oi];
    if (Date.now() - t00 > budgetMs + more + farMore) { out.left.push({ why: 'out of time', from: i }); break; }
    const sel = `[data-preserve-pf="${i}"]`;
    // (the page may scroll smoothly: the part is measured once it has come to a stop)
    const at = await page.evaluate(async (sel) => { const e = document.querySelector(sel); if (!e) return null; e.scrollIntoView({ block: 'center', behavior: 'instant' });
      for (let k = 0, y = -1; k < 14; k++) { await new Promise((f) => setTimeout(f, 70)); const t = e.getBoundingClientRect().top; if (Math.abs(t - y) < 0.5) break; y = t; }
      const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: Math.round(r.width), h: Math.round(r.height), py: Math.round(r.top + scrollY) }; }, sel).catch(() => null);
    if (!at) continue;
    await far(); await sleep(120);
    // (with pointerFarParts the part is first given up to three seconds to stop gliding: one that answers the pointer
    // from far off was set going by the pointer being parked, and read as changing by itself)
    if (farOn) await page.evaluate(async (sel) => { const W = window.__pvPf, e = document.querySelector(sel); let a = ''; for (let k = 0; k < 25; k++) { const b = JSON.stringify(W.read(e)); if (k && a === b) break; a = b; await new Promise((f) => setTimeout(f, 120)); } }, sel).catch(() => {});
    // Rest, twice (what changes by itself is not the pointer's doing), then with the pointer close by.
    const rest = await page.evaluate(async (sel) => { const W = window.__pvPf, e = document.querySelector(sel); await W.frames(2); const a = W.read(e); await new Promise((f) => setTimeout(f, 220)); const b = W.read(e); const r = e.getBoundingClientRect(); return { a, b, x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, sel).catch(() => null);
    if (!rest) continue;
    let cx = at.x, cy = at.y, isFar = false;
    const look = async (dx, dy, wait = 0, frames = 2) => { const x = cx + dx, y = cy + dy; if (x < 1 || y < 1 || x > vw - 2 || y > vh - 2) return null; await page.mouse.move(x, y); if (wait) await sleep(wait); return page.evaluate(async ([sel, n]) => { const W = window.__pvPf; if (n) await W.frames(n); return W.read(document.querySelector(sel)); }, [sel, frames]).catch(() => null); };
    const props = Object.keys(rest.a).filter((k) => rest.a[k] && rest.b[k] && rest.a[k].every((v, j) => Math.abs(v - rest.b[k][j]) < 0.02));
    // (a transform's first four numbers are its turn and size: a hundredth there is a visible lean)
    const differs = (a, b, k) => a[k] && b[k] && a[k].some((v, j) => Math.abs(v - b[k][j]) > (k === 'opacity' || k === 'scale' || (wide && k === 'transform' && j < 4) ? 0.01 : 0.15));
    // A part that answers the pointer from far off (a picture that drifts toward the pointer from 600 px away and
    // more: three on one template, Jeremy's review of spot check 4, gap row 295). With the pointer parked in the
    // window's corner such a part is not at rest, so neither its "rest" above nor its middle was true, and no ring of
    // spots this side of 285 px found it calm: it was left out. It is known by looking different with the pointer in
    // the corner across the window. Its rest and its middle are then read with the page scrolled until the part is
    // 1500 px or more from the pointer, and its spots go out in wider rings to the window's edges (a spot outside
    // the window is left empty, and the copy reads past it to the spots beside it or nearer in). A page too short to get that far away leaves
    // the part out as before. PRESERVE_OFF=pointerFarParts
    if (farOn) {
      const o = await look(vw - 4 - cx, vh - 4 - cy, 500);
      if (o && props.some((k) => differs(rest.a, o, k))) {
        await far();
        if (!later.has(i)) { later.add(i); order.push(i); continue; }
        if (++fars > 4) { out.left.push({ y: at.py, why: 'follows the pointer from afar', rings: 0 }); continue; }
        const away = await page.evaluate((sel) => {
          const e = document.querySelector(sel), r = e.getBoundingClientRect(), py = r.top + r.height / 2 + scrollY;
          const top = Math.max(0, document.documentElement.scrollHeight - innerHeight), t = py > top + innerHeight - py ? 0 : top;
          if (Math.abs(py - (t + 3)) < 1500) return false;
          scrollTo({ top: t, behavior: 'instant' }); return true;
        }, sel).catch(() => false);
        // (the pointer is moved a little after each scroll: the site hears of where it now is on the page)
        if (away) { await page.mouse.move(7, 6); await page.mouse.move(3, 3); }
        const tr = away && await page.evaluate(async (sel) => {
          const W = window.__pvPf, e = document.querySelector(sel);
          let a = null; for (let k = 0; k < 40; k++) { await new Promise((f) => setTimeout(f, 120)); const b = W.read(e); if (a && JSON.stringify(a) === JSON.stringify(b)) break; a = b; }
          const q = e.getBoundingClientRect(), pc = [q.left + q.width / 2 + scrollX, q.top + q.height / 2 + scrollY];
          scrollTo({ top: Math.max(0, Math.round(pc[1] - innerHeight / 2)), behavior: 'instant' });
          for (let k = 0, y = -1; k < 14; k++) { await new Promise((f) => setTimeout(f, 70)); if (Math.abs(scrollY - y) < 0.5) break; y = scrollY; }
          return { a, x: pc[0] - scrollX, y: pc[1] - scrollY };
        }, sel).catch(() => null);
        if (away) { await page.mouse.move(7, 6); await page.mouse.move(3, 3); }
        if (tr && tr.a && tr.x > 1 && tr.y > 1 && tr.x < vw - 2 && tr.y < vh - 2) { rest.a = tr.a; cx = tr.x; cy = tr.y; isFar = true; farMore += 60000; }
        else { await far(); out.left.push({ y: at.py, why: 'follows the pointer from afar', rings: 0 }); continue; }
      }
    }
    let near = await look(26, 17), near2 = near && await look(26, 17, 160);
    if (!near || !near2) { out.left.push({ y: at.py, why: 'could not be reached' }); continue; }
    // A wide part that leans by how far the pointer is from its middle does next to nothing with the pointer at its
    // middle: it is asked again a quarter of the way out, and given longer.
    if (wide && (at.w > 200 || at.h > 200) && !props.some((k) => differs(rest.a, near2, k))) { const qx = Math.round(at.w / 4), qy = Math.round(at.h / 4), n1 = await look(qx, qy), n2 = n1 && await look(qx, qy, 450); if (n1 && n2) { near = n1; near2 = n2; } }
    const keys = props.filter((k) => differs(rest.a, near2, k));
    if (!keys.length) { await far(); out.left.push({ y: at.py, why: 'no change with the pointer near' }); continue; }
    // Still on its way after two frames with transitions off: the site's own code eases it. Each spot then waits.
    // (A small difference is not easing: a site that measures the part where it now is gets a slightly different
    // answer once the part has moved, and a part that also drifts by itself never reads quite the same twice.)
    const gone = (a, b, k) => a[k] && b[k] ? Math.max(...a[k].map((v, j) => Math.abs(v - b[k][j]))) : 0;
    const eased = keys.some((k) => differs(near, near2, k) && gone(near, near2, k) > Math.max(k === 'opacity' || k === 'scale' ? 0.05 : 1.5, 0.3 * gone(rest.a, near2, k))), wait = eased ? 260 : 0;
    const flat = (o) => keys.flatMap((k) => o[k] || rest.a[k]), R0 = flat(rest.a), M = R0.map(() => 0), same = (v) => v.every((x, j) => Math.abs(x - R0[j]) < Math.max(0.12, tau ? 0.04 * M[j] : 0));
    // Not eased: the look is there as soon as the pointer is (read at once, no waiting for a frame). Checked once.
    const q0 = await look(-22, 19, 0, 0) || near, q1 = await look(-22, 19, 0, 2) || near;
    const quick = !eased && keys.every((k) => gone(q0, q1, k) <= Math.max(k === 'opacity' || k === 'scale' ? 0.05 : 1.5, 0.3 * gone(rest.a, q1, k))), ok = (q) => keys.every((k) => gone(q, q1, k) <= Math.max(k === 'opacity' || k === 'scale' ? 0.05 : 1.5, 0.3 * gone(rest.a, q1, k)));
    // (or after one frame, where the site's code waits for the next frame to act)
    await look(26, 17, 0, 2); const fr = quick ? 0 : !eased && ok(await look(-22, 19, 0, 1) || near) ? 1 : 2;
    // A part wider than the rings reach (a block 700 px across that moves with the pointer anywhere over it) is asked
    // out past its corners, at fewer rings and more angles, or its far ring is still inside it and it reads as one
    // that follows the pointer from afar. PRESERVE_OFF=pointerWideParts
    const span = Math.hypot(at.w, at.h) / 2, big = wide && span + 30 > RINGS[RINGS.length - 1];
    // (a part read from far off also gets a ring at each distance where a line of spots meets the window's edge, so
    // that its look with the pointer right at the edge is read and not guessed)
    const edgeR = [], limA = []; if (isFar) for (let a = 0; a < 12; a++) { const th = a / 12 * 2 * Math.PI, c = Math.cos(th), sn = Math.sin(th); const lim = Math.min(Math.abs(c) > 1e-6 ? (c > 0 ? vw - 3 - cx : cx - 2) / Math.abs(c) : 1e9, Math.abs(sn) > 1e-6 ? (sn > 0 ? vh - 3 - cy : cy - 2) / Math.abs(sn) : 1e9); const r = Math.floor(lim) - 1; limA.push(r); if (r > 40 && !edgeR.some((x) => Math.abs(x - r) < 90)) edgeR.push(r); }
    const farR = isFar ? FAR_RINGS.filter((r) => !edgeR.some((x) => Math.abs(x - r) < 30)).concat(edgeR).sort((x, y) => x - y) : null;
    const ANG = big || isFar ? 12 : ANGLES, RS = isFar ? farR : big ? [14, 50, 100, 160, 225, 290].concat(Array.from({ length: Math.ceil((span + 50 - 290) / 65) }, (_, j) => 290 + 65 * (j + 1))) : RINGS;
    // Eased slowly by the site's own code (a block that takes most of a second to reach its place): the wait above
    // read each spot a quarter of the way there, so the copy's part barely moved. How fast it closes on its place is
    // timed once, with the pointer put near it from rest; where it closes the way a part eased frame by frame does
    // (the same share of what is left in each stretch of time), each spot is read twice and its place worked out
    // from the two, and otherwise each spot is waited out. The stand-in eases at the pace found (tau, in ms).
    // PRESERVE_OFF=pointerSlowEase
    let tau = 0, spot = (dx, dy) => look(dx, dy, wait, fr);
    if (eased && slow) {
      await far(); await sleep(900);
      await page.mouse.move(cx + 26, cy + 17);
      const S = await page.evaluate(async (sel) => { const W = window.__pvPf, e = document.querySelector(sel), out = []; for (let k = 0; k < 18; k++) { out.push([performance.now(), W.read(e)]); await new Promise((f) => setTimeout(f, 70)); } return out; }, sel).catch(() => null);
      if (S && S.length > 6) {
        const A = flat(S[0][1]), F = flat(S[S.length - 1][1]), j = A.reduce((b, v, q) => (Math.abs(v - F[q]) > Math.abs(A[b] - F[b]) ? q : b), 0), full = Math.abs(A[j] - F[j]);
        const d = (o) => Math.abs(flat(o)[j] - F[j]) / (full || 1), settled = full > 0 && d(S[S.length - 3][1]) < 0.04;
        const cross = (lvl) => { for (let k = 1; k < S.length; k++) if (d(S[k][1]) <= lvl) { const a = d(S[k - 1][1]), b = d(S[k][1]); return S[k - 1][0] + (S[k][0] - S[k - 1][0]) * (a - lvl) / ((a - b) || 1) - S[0][0]; } return 0; };
        const t1 = settled ? cross(1 / Math.E) : 0, t2 = settled ? cross(1 / (Math.E * Math.E)) : 0;
        if (t1 > 110) {
          tau = Math.round(t1);
          more = 120000;
          // (frame by frame: the second "e-fold" takes as long as the first)
          if (t2 > 0 && Math.abs((t2 - t1) / t1 - 1) < 0.35) {
            tau = Math.round(t2 / 2);
            spot = async (dx, dy) => { const x = cx + dx, y = cy + dy; if (x < 1 || y < 1 || x > vw - 2 || y > vh - 2) return null; await page.mouse.move(x, y);
              const r = await page.evaluate(async ([sel, pre]) => { const W = window.__pvPf, e = document.querySelector(sel); await new Promise((f) => setTimeout(f, pre)); await W.frames(2); const ta = performance.now(), a = W.read(e); await new Promise((f) => setTimeout(f, 170)); return [performance.now() - ta, a, W.read(e)]; }, [sel, Math.min(150, Math.round(tau * 0.6))]).catch(() => null);
              if (!r) return null; const f = 1 / (1 - Math.exp(-r[0] / tau)), o = {}; for (const k in r[2]) o[k] = r[1][k] && r[2][k] ? r[1][k].map((v, q) => v + (r[2][k][q] - v) * f) : r[2][k]; return o; };
          } else { const w = Math.min(900, Math.round(3.5 * tau)); spot = (dx, dy) => look(dx, dy, w, fr); }
        }
      }
      await far(); await sleep(tau ? Math.min(900, 4 * tau) : 0);
    }
    const centre = await spot(0, 0), rings = [], V = [];
    let calm = 0, broke = false;
    for (const r of RS) {
      const row = [];
      // (far-off part: a spot up to a seventh past the window's edge is read at the edge and stands for its ring)
      for (let a = 0; a < ANG; a++) { const th = a / ANG * 2 * Math.PI, rr = isFar && r > limA[a] && limA[a] >= r * 0.86 ? limA[a] : r, o = await spot(Math.round(rr * Math.cos(th)), Math.round(rr * Math.sin(th))); row.push(o ? flat(o) : null); }
      if (Date.now() - t00 > budgetMs + more + farMore + 15000) { broke = true; break; }
      if (isFar && row.every((v) => !v)) break;
      for (const v of row) if (v) v.forEach((x, j) => { M[j] = Math.max(M[j], Math.abs(x - R0[j])); });
      rings.push(r); V.push(row);
      if (row.every((v) => !v || same(v))) { if (++calm >= 1 && rings.length >= 3) break; } else calm = 0;
    }
    // Where the part lets go all at once (still most of the way out at its last ring that moved, at rest at the next):
    // the copy's part faded back across the gap between those two rings, 65 px on a big part, where the live one keeps
    // its full swing up to the edge. The edge is found by halving that gap along the angle that moved most, and a
    // ring is read just inside it and just outside it. PRESERVE_OFF=pointerWideParts
    if (wide && !broke && rings.length >= 3 && calm) {
      const li = rings.length - 2, dev = (v) => (v ? Math.max(...v.map((x, j) => (M[j] ? Math.abs(x - R0[j]) / M[j] : 0))) : 0);
      const a0 = V[li].reduce((b, v, a) => (dev(v) > dev(V[li][b]) ? a : b), 0);
      if (dev(V[li][a0]) > 0.5 && rings[li + 1] - rings[li] > 12) {
        const th = a0 / ANG * 2 * Math.PI; let lo = rings[li], hi = rings[li + 1];
        while (hi - lo > 6) { const m = Math.round((lo + hi) / 2), o = await spot(Math.round(m * Math.cos(th)), Math.round(m * Math.sin(th))); if (!o) break; if (same(flat(o))) hi = m; else lo = m; }
        if (hi - lo <= 6) for (const r of [hi, lo]) { if (r === rings[li] || r === rings[li + 1]) continue; const row = []; for (let a = 0; a < ANG; a++) { const t = a / ANG * 2 * Math.PI, o = await spot(Math.round(r * Math.cos(t)), Math.round(r * Math.sin(t))); row.push(o ? flat(o) : null); } rings.splice(li + 1, 0, r); V.splice(li + 1, 0, row); }
      }
    }
    await far();
    const all = V.flat().filter(Boolean), distinct = new Set(all.map((v) => v.map((x) => x.toFixed(1)).join())).size;
    const last = V[V.length - 1] || [];
    if (broke) { out.left.push({ y: at.py, why: 'out of time' }); continue; }
    if (distinct < 5) { out.left.push({ y: at.py, why: 'on or off only (a hover effect)', distinct }); continue; }
    const open = !last.every((v) => !v || same(v));
    if (open && !isFar) { out.left.push({ y: at.py, why: 'follows the pointer from afar', rings: rings.length }); continue; }
    // Only the numbers that change are kept; the rest stand as at rest.
    const ix = R0.map((_, j) => j).filter((j) => all.some((v) => Math.abs(v[j] - R0[j]) > 0.05));
    const cut = (v) => (v ? ix.map((j) => +(tau && same(v) ? R0[j] : v[j]).toFixed(2)) : null);
    // A part that answers only while the pointer is over it (every spot read outside its own box was at rest, some
    // inside were not) ends at its edge, not at the next ring of spots out: between its last ring inside and the
    // first one outside, the copy's part sat part of the way back to rest. Its half size is saved, and the copy
    // leaves the spots outside out of the blend. PRESERVE_OFF=pointerWideParts
    let box = null;
    if (wide && !isFar && at.w > 200 && at.h > 0) {
      let out0 = 0, outMoved = 0, inMoved = 0;
      V.forEach((row, j) => row.forEach((v, a) => { if (!v) return; const th = a / ANG * 2 * Math.PI, x = rings[j] * Math.cos(th), y = rings[j] * Math.sin(th), outside = Math.abs(x) > at.w / 2 + 4 || Math.abs(y) > at.h / 2 + 4, inside = Math.abs(x) < at.w / 2 - 4 && Math.abs(y) < at.h / 2 - 4; if (outside) { out0++; if (!same(v)) outMoved++; } else if (inside && !same(v)) inMoved++; }));
      if (out0 >= 4 && !outMoved && inMoved >= 4) box = [Math.round(at.w / 2), Math.round(at.h / 2)];
    }
    const n = data.length;
    data.push({ k: keys, z: R0.map((x) => +x.toFixed(3)), ix, r: rings, n: ANG, c: cut(centre ? flat(centre) : R0), v: V.map((row) => row.map(cut)), ease: eased ? 1 : 0, ...(tau ? { tau } : {}), ...(box ? { box } : {}), ...(isFar ? { hole: 1 } : {}), ...(isFar && open ? { far: 1 } : {}) });
    await page.evaluate(([sel, n]) => { document.querySelector(sel)?.setAttribute('data-pv-pf', String(n)); }, [sel, n]);
    out.kept++; out.parts.push({ y: at.py, w: at.w, props: keys, reach: rings[rings.length - 1], eased, frames: fr, ...(tau ? { tau } : {}), ...(isFar ? { far: open ? 'to the window\'s edge' : 'calm at the last ring' } : {}) });
  }
  await far();
  await page.evaluate((data) => {
    document.getElementById('preserve-pf-hold')?.remove();
    document.querySelectorAll('[data-preserve-pf]').forEach((e) => e.removeAttribute('data-preserve-pf'));
    if (data.length) { let el = document.getElementById('preserve-pf-data'); if (!el) { el = document.createElement('script'); el.type = 'application/x-preserve-acts'; el.id = 'preserve-pf-data'; document.body.appendChild(el); } el.textContent = JSON.stringify(data); }
    delete window.__pvPf; scrollTo(0, 0);
  }, data).catch(() => {});
  // (the page is back at its top: a part that answers the pointer from far off hears of it by a small move)
  if (out.parts.some((q) => q.far)) { await page.mouse.move(7, 6); await page.mouse.move(3, 3); }
  // (a part the site eases slowly is given the time to glide back to rest before the page is saved)
  await sleep(Math.max(300, Math.min(1800, 6 * Math.max(0, ...data.map((d) => d.tau || 0)))));
  return out;
}

// The stand-in: each part's look for where the pointer is, worked out between the spots kept (rings round the part's
// middle, as it rests). Past the last ring the part is given back to the stylesheet. Only where there is a pointer;
// held still for our own tools.
export const POINTER_FIELD_SCRIPT = `<script id="preserve-pf">(function(){
var D;try{D=JSON.parse(document.getElementById('preserve-pf-data').textContent)}catch(x){return}
if(!D||!D.length||window.__pvStill||!(window.matchMedia&&matchMedia('(hover: hover)').matches))return;
var P=[];D.forEach(function(d,i){var e=document.querySelector('[data-pv-pf="'+i+'"]');if(e)P.push({e:e,d:d,c:null,on:false,cur:null,goal:null,tm:0})});
if(!P.length)return;
var N={transform:6,translate:2,opacity:1,scale:2,rotate:1};
function str(k,v){return k==='transform'?'matrix('+v.join(',')+')':k==='translate'?v[0]+'px '+v[1]+'px':k==='rotate'?v[0]+'deg':k==='scale'?v[0]+' '+v[1]:String(v[0])}
function put(p,v){var d=p.d,z=d.z.slice(),o=0;d.ix.forEach(function(j,q){z[j]=v[q]});d.k.forEach(function(k){p.e.style.setProperty(k,str(k,z.slice(o,o+N[k])),'important');o+=N[k]});p.on=true}
function clear(p){if(!p.on)return;p.d.k.forEach(function(k){p.e.style.removeProperty(k)});p.on=false;p.cur=null;p.tm=performance.now()}
function mid(p){var r=p.e.getBoundingClientRect();p.c=[r.left+r.width/2+scrollX,r.top+r.height/2+scrollY]}
function mix(a,b,t){if(!a)return b;if(!b)return a;return a.map(function(x,j){return x+(b[j]-x)*t})}
function rest(p){return p.d.ix.map(function(j){return p.d.z[j]})}
function val(p,dx,dy){var d=p.d,R=d.r,n=d.n,r=Math.sqrt(dx*dx+dy*dy);if(r>=R[R.length-1]){if(!d.far||r>5000)return null;var s=(R[R.length-1]-0.01)/r;dx*=s;dy*=s;r*=s}
var B=d.box;if(B&&(Math.abs(dx)>B[0]||Math.abs(dy)>B[1]))return null;
var th=Math.atan2(dy,dx);if(th<0)th+=2*Math.PI;var f=th/(2*Math.PI)*n,a0=Math.floor(f)%n,a1=(a0+1)%n,t=f-Math.floor(f),k=0;while(R[k]<=r)k++;
function at(j,a){var v=d.v[j][a];if(!v||!B)return v;var w=a/n*2*Math.PI;return Math.abs(R[j]*Math.cos(w))>B[0]||Math.abs(R[j]*Math.sin(w))>B[1]?null:v}
function ring(j){if(j<0)return d.c;var v=mix(at(j,a0),at(j,a1),t);if(!v&&d.hole){for(var q=j-1;q>=0&&!v;q--)v=mix(at(q,a0),at(q,a1),t);return v||d.c}return v||(B?null:rest(p))}
if(B){var lo=ring(k-1),hi=ring(k),q=k-1;while(!lo&&q>=0)lo=ring(--q);return mix(lo,hi,(r-(k?R[k-1]:0))/(R[k]-(k?R[k-1]:0)))||rest(p)}
return mix(ring(k-1),ring(k),(r-(k?R[k-1]:0))/(R[k]-(k?R[k-1]:0)))}
var mx=0,my=0,raf=0,lt=0;
function step(now){raf=0;var more=false,dt=Math.min(100,now-(lt||now));lt=now;
P.forEach(function(p){if(!p.c||(!p.on&&now-p.tm>1500)){if(!p.on){mid(p);p.tm=now}}
var g=val(p,mx-p.c[0],my-p.c[1]);
if(!p.d.ease){if(g)put(p,g);else clear(p);return}
var z=rest(p),goal=g||z;p.cur=p.cur||z;var q=1-Math.exp(-dt/(p.d.tau||90)),far=0;p.cur=p.cur.map(function(x,j){var y=x+(goal[j]-x)*q;far=Math.max(far,Math.abs(goal[j]-y));return y});
if(far<0.004){if(g){p.cur=goal;put(p,goal)}else clear(p);return}put(p,p.cur.map(function(x){return Math.round(x*1000)/1000}));more=true});
if(more)raf=requestAnimationFrame(step);else lt=0}
addEventListener('mousemove',function(e){mx=e.clientX+scrollX;my=e.clientY+scrollY;if(!raf)raf=requestAnimationFrame(step)},{passive:true});
document.documentElement.addEventListener('mouseleave',function(){mx=my=-1e6;if(!raf)raf=requestAnimationFrame(step)});
addEventListener('resize',function(){P.forEach(function(p){clear(p);p.c=null})});
})();</script>`;
