import fs from 'node:fs';

// Earlier fixes, written for other Preserves, that the model can look up once it knows the cause (Jeremy, 2026-12-03:
// diagnose, check whether the cause has been seen before, reuse that fix when it has, build a new one only when it
// hasn't). known: [{ ref, cause: { where, part, what, touched }, summary, code: [text] }]. What the earlier fix replaced
// on the other site's page is never part of it: only the cause, the summary and the code we wrote.
const words = (t) => new Set(String(t || '').toLowerCase().match(/[a-z][a-z0-9-]{3,}/g) || []);
export function earlierFixes(known, q, max = 3) {
  const qw = words(`${q.part} ${q.what}`), qp = String(q.part || '').toLowerCase().trim();
  return (known || []).map((k) => {
    const c = k.cause || {}, kw = words(`${c.part} ${c.what}`);
    const both = [...qw].filter((w) => kw.has(w)).length, overlap = both / Math.max(1, Math.min(qw.size, kw.size));
    const samePart = !!qp && (qp === c.part || (c.touched || []).includes(qp));
    return { k, score: (samePart ? 2 : 0) + (c.where === q.where ? 0.5 : 0) + overlap };
  }).filter((x) => x.score >= 1).sort((a, b) => b.score - a.score).slice(0, max).map((x) => x.k);
}
// From the saved fixes of other Preserves (rows of copy_pin.meta->'fix' with their pin id) to what the model may see.
export function knownFrom(rows) {
  return (rows || []).filter((r) => r?.fix?.cause && r.fix.cause.where !== 'not-found').map((r) => ({
    ref: `pin:${r.id}`, cause: r.fix.cause, summary: String(r.fix.summary || '').slice(0, 1000),
    code: [...(r.fix.edits || []).map((e) => e.new), ...(r.fix.adds || []).flatMap((a) => [a.css, a.js])].filter(Boolean).map((t) => String(t).slice(0, 3000)).slice(0, 6),
  }));
}
export function loadKnown(file = process.env.PRESERVE_KNOWN_FIXES) { try { return file ? JSON.parse(fs.readFileSync(file, 'utf8')) : []; } catch { return []; } }
