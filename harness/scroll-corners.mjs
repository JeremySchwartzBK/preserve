// Where a scroll record should look again. The recorder reads a part at stops a quarter of a window apart and the copy
// goes in straight lines from stop to stop, so a fade that reaches full strength between two stops, or a slide that ends
// there, was cut off: a drawing topped out at about 80% and never finished sliding in (a first copy's own fix,
// 2026-12-26). Where the lines on the two sides of a gap meet inside it, that is where the look most likely turns: the
// recorder goes there and reads the live page (capture.mjs scrollLinked). Nothing here is written into a copy; a wrong
// guess costs one more look. PRESERVE_OFF=scrollCorners
//   ys     the stops, top to bottom
//   looks  one row a stop, each a list of numbers (place, size, strength ...), or null where a look could not be read
//   ends   per number, the lowest and highest it can be ([0, 1] for strength), or null
//   small  per number, a difference too small to see
// Returns the places to read, top to bottom.
export function turningStops(ys, looks, { ends = [], small = [] } = {}) {
  const out = new Set();
  for (let i = 0; i + 1 < ys.length; i++) {
    const A = looks[i], B = looks[i + 1], gap = ys[i + 1] - ys[i]; if (!A || !B || gap < 40) continue;
    const P = looks[i - 1], N = looks[i + 2];
    for (let c = 0; c < A.length; c++) {
      const s = small[c] ?? 0.5;
      const l = P ? (A[c] - P[c]) / (ys[i] - ys[i - 1]) : 0, r = N ? (N[c] - B[c]) / (ys[i + 2] - ys[i + 1]) : 0;
      if (Math.abs(l - r) * gap <= s * 4) continue;
      const y = (B[c] - r * ys[i + 1] - A[c] + l * ys[i]) / (l - r); if (!(y > ys[i] && y < ys[i + 1])) continue;
      const v = A[c] + l * (y - ys[i]), [lo, hi] = ends[c] || [-Infinity, Infinity], w = Math.min(hi, Math.max(lo, v));
      // How far the straight line between the two stops is from it there: nothing to see, nothing to read.
      if (Math.abs(w - (A[c] + (B[c] - A[c]) * (y - ys[i]) / gap)) <= s) continue;
      const at = w === v ? [y] : [l && ys[i] + (w - A[c]) / l, r && ys[i + 1] + (w - B[c]) / r];   // held at its end for a while: both ends of the hold
      for (const q of at) if (q && q > ys[i] + 4 && q < ys[i + 1] - 4) out.add(Math.round(q));
    }
  }
  return [...out].sort((a, b) => a - b);
}
// The stops of many parts together: places within `near` of each other are one, at most `max`, those most parts ask for first.
export function gatherStops(lists, { near = 6, max = 40 } = {}) {
  const all = lists.flat().sort((a, b) => a - b), groups = [];
  for (const y of all) { const g = groups[groups.length - 1]; if (g && y - g[0] <= near) g.push(y); else groups.push([y]); }
  return groups.sort((a, b) => b.length - a.length).slice(0, max).map((g) => g[g.length >> 1]).sort((a, b) => a - b);
}
