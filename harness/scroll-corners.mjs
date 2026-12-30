// The turning points a scroll record misses. The recorder reads a part at stops a quarter of a window apart and the copy
// goes in straight lines from stop to stop, so a fade that reaches full strength between two stops, or a slide that ends
// there, was cut off: a drawing topped out at about 80% and never finished sliding in (a first copy's own fix,
// 2026-12-26). Such moves are straight lines themselves. Where two stops or more on each side of a gap lie on a line
// (or the look does not change at all there) and the two lines meet inside the gap, the place where they meet is added.
// A curve is left as it is: its stops lie on no line. Opacity stops at 0 and 1, so a line that runs past them holds there.
// Points are [y, transform, opacity, blur?, width?] (capture.mjs scrollLinked). Runs in the page too: keep it self-contained.
// PRESERVE_OFF=scrollCorners
export function scrollCorners(pts) {
  const mat = (m) => { if (m === 'none') return [1, 0, 0, 1, 0, 0]; const k = /^matrix\((.*)\)$/.exec(m || ''); const v = k ? k[1].split(',').map(Number) : []; return v.length === 6 && v.every(Number.isFinite) ? v : null; };
  const P = pts.map((p) => { const m = mat(p[1]); return m && { y: p[0], v: [...m, +p[2], +(p[3] || 0), +(p[4] || 0)] }; });
  if (P.length < 4 || P.some((p) => !p)) return pts;
  // A part that turns: its numbers follow no straight line, only its place and its strength are looked at if it holds still.
  const turns = P.some((p) => Math.abs(p.v[1] - P[0].v[1]) > 1e-4 || Math.abs(p.v[2] - P[0].v[2]) > 1e-4);
  const small = [2e-3, 2e-3, 2e-3, 2e-3, 0.6, 0.6, 4e-3, 0.05, 0.6];   // what a reading may be off by
  const add = [];
  for (let i = 1; i + 2 < P.length; i++) {
    const A = P[i], B = P[i + 1], gap = B.y - A.y; if (gap < 20) continue;
    const slope = (a, b, c) => (b.v[c] - a.v[c]) / ((b.y - a.y) || 1);
    // The line on one side: the last two stops, with the one before them on the same line, or nothing changing there.
    const line = (p, q, r, c) => { const s = slope(p, q, c); if (Math.abs(q.v[c] - p.v[c]) <= 1e-6) return 0; if (!r) return null; return Math.abs(r.v[c] - (p.v[c] + s * (r.y - p.y))) <= small[c] + 0.01 * Math.abs(r.v[c] - p.v[c]) ? s : null; };
    const at = {};   // channel -> its look inside the gap
    const ys = new Set();
    for (let c = 0; c < 9; c++) {
      if (turns && c < 6) continue;
      const l = line(P[i - 1], A, P[i - 2], c), r = line(P[i + 2], B, P[i + 3], c); if (l === null || r === null || Math.abs(l - r) * gap <= small[c] * 3) continue;
      const y = (B.v[c] - r * B.y - A.v[c] + l * A.y) / (l - r); if (!(y > A.y + gap * 0.04 && y < B.y - gap * 0.04)) continue;
      const v = A.v[c] + l * (y - A.y), lo = c === 6 ? 0 : -Infinity, hi = c === 6 ? 1 : c === 7 ? Infinity : Infinity, w = Math.min(hi, Math.max(lo, v));
      if (w !== v) { if (l) ys.add(A.y + (w - A.v[c]) / l); if (r) ys.add(B.y + (w - B.v[c]) / r); } else ys.add(y);
      at[c] = (z) => Math.min(hi, Math.max(lo, z < y ? A.v[c] + l * (z - A.y) : B.v[c] + r * (z - B.y)));
    }
    for (const y0 of [...ys].sort((a, b) => a - b)) {
      const y = Math.round(y0); if (y <= A.y || y >= B.y || add.some((q) => Math.abs(q[0] - y) < 4)) continue;
      const v = A.v.map((a, c) => (at[c] ? at[c](y0) : a + (B.v[c] - a) * ((y - A.y) / gap))), n = (x) => +x.toFixed(5);
      if (turns && !(pts[i][1] === pts[i + 1][1])) continue;
      const none = pts[i][1] === 'none' && pts[i + 1][1] === 'none' && !Object.keys(at).some((c) => c < 6);
      add.push([y, none ? 'none' : turns ? pts[i][1] : `matrix(${v.slice(0, 6).map(n).join(', ')})`, typeof pts[i][2] === 'string' ? String(n(v[6])) : n(v[6]), ...(pts[i].length > 3 ? [n(v[7])] : []), ...(pts[i].length > 4 ? [n(v[8])] : [])]);
    }
  }
  return add.length ? [...pts, ...add].sort((a, b) => a[0] - b[0]) : pts;
}
