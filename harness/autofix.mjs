// Part C of the first-time-right plan (Jeremy, 2026-12-07): before the person's first review, the first copy runs
// refinement's own fix step (fix-pins.mjs) on findings the check is almost always right about, so the person never sees
// them. Only kinds people have always confirmed when they answered (missing pictures, lost dragging, broken dropdowns,
// slideshows that don't play on their own); doubtful kinds stay for the person to judge.
//
// Limits per Preserve (Jeremy: start with these, revisit before launch): at most 5 findings, about 3 minutes added and
// about $0.50 of AI. A fix that isn't kept leaves the copy as it was and the finding shows at review as usual; what was
// tried rides on the finding, so a later refinement tries something else.
//
// A finding that was fixed is taken out of the verdict and kept under reason.autoFixed, and verdict.info.autoFix records
// every attempt (what, kept or not, time, cost), so we can count how many fixes a Preserve typically gets.
// Off unless PRESERVE_AUTOFIX=on (and the fix step itself is on: fix-pins.mjs fixEnabled). Never throws.
import { fixPins, fixEnabled } from './fix-pins.mjs';
import { HIDDEN } from '../app/review-messages.js';

export const CONFIDENT = new Set(['broken-images', 'drag-lost', 'dropdown-broken', 'gallery-does-not-autoplay']);
export const LIMITS = { findings: 5, ms: 3 * 60e3, usd: 0.5 };
export const autoFixOn = () => process.env.PRESERVE_AUTOFIX === 'on' && fixEnabled();

// List prices per million tokens for the fix step's model (as try-fix-pin.mjs): input $4, output $20, cache read $0.20,
// cache write $5.
export const usdOf = (t = {}) => ((t.in || 0) * 4 + (t.out || 0) * 20 + (t.cacheRead || 0) * 0.2 + (t.cacheWrite || 0) * 5) / 1e6;

// The spots worth fixing: confident kinds, shown to the person, on one block, and not judged doubtful by the AI's look
// (ai-vet.mjs: false alarms are already gone; "unsure" ones stay for the person).
export function pickSpots(verdict, max = LIMITS.findings) {
  const out = [];
  for (const r of verdict?.reasons || []) {
    if (!CONFIDENT.has(r.code) || HIDDEN.has(r.code) || r.quiet) continue;
    for (const s of r.spots || []) {
      if (!s.blockId || s.vet?.verdict === 'unsure' || s.vet?.verdict === 'false-alarm') continue;
      // One attempt per issue: the same kind on the same block in the other layout is the same issue.
      if (out.some(([rr, o]) => rr.code === r.code && o.blockId === s.blockId)) continue;
      out.push([r, s]);
      if (out.length >= max) return out;
    }
  }
  return out;
}

export async function autoFix(verdict, { liveUrl, copyDir, dir, log = () => {}, limits = LIMITS, fixer = fixPins, client = null, force = false }) {
  if (!force && !autoFixOn()) return verdict;
  if (!verdict?.reasons?.length) return verdict;
  const todo = pickSpots(verdict, limits.findings);
  if (!todo.length) return verdict;
  // The fixer's own deadline leaves room for its closing comparison of a fix the model says matches (about 30 s), so
  // the whole step stays within the time limit.
  const t0 = Date.now(), deadline = t0 + limits.ms, fixBy = deadline - Math.min(30e3, limits.ms / 4), record = { tried: 0, fixed: 0, notFixed: 0, skipped: 0, ms: 0, usd: 0, attempts: [] };
  for (const [r, s] of todo) {
    if (Date.now() >= fixBy || record.usd >= limits.usd) { record.skipped++; continue; }
    record.tried++;
    const pin = { block_id: s.blockId, layout: s.layout || 'desktop', body: s.vet?.say || r.detail || r.code, code: r.code, from: 'check' };
    let res;
    try { [res] = await fixer([pin], { liveUrl, copyDir, dir: `${dir}/${record.tried}`, log: (m) => log(`autofix ${record.tried}: ${m}`), deadline: fixBy, client }); }
    catch (e) { res = { fixed: { error: String(e.message || e).split('\n')[0].slice(0, 200) } }; }
    const f = res?.fixed || {}, usd = usdOf(f.tokens);
    record.usd += usd;
    const kept = !!(res?.fix && f.kept);
    record[kept ? 'fixed' : 'notFixed']++;
    record.attempts.push({ code: r.code, block: s.blockId, layout: pin.layout, kept, summary: f.summary || f.error || null, why: f.why || null, cause: f.cause || null, turns: f.turns ?? null, ms: f.ms ?? null, usd: +usd.toFixed(3) });
    // The same issue on the other layout is the same block: the fix covers it too (it may change both page files).
    for (const twin of (r.spots || []).filter((x) => x.blockId === s.blockId)) {
      if (kept) twin.autoFixed = { summary: f.summary, fix: res.fix };
      else if (f.summary || f.tried_code || f.error) twin.autoTry = { summary: f.summary || f.error || '', why: f.why || null, code: f.tried_code || null };
    }
  }
  record.ms = Date.now() - t0; record.usd = +record.usd.toFixed(3);
  // A fixed spot no longer holds the copy back, as with a false alarm (ai-vet.mjs); it stays on record under autoFixed.
  for (const r of verdict.reasons) {
    const done = (r.spots || []).filter((s) => s.autoFixed);
    if (!done.length) continue;
    r.autoFixed = [...(r.autoFixed || []), ...done];
    r.spots = r.spots.filter((s) => !s.autoFixed);
  }
  const gone = verdict.reasons.filter((r) => r.autoFixed?.length && !r.spots.length);
  verdict.reasons = verdict.reasons.filter((r) => !gone.includes(r));
  (verdict.info ||= {}).autoFix = { ...record, limits, clearedKinds: gone.map((r) => r.code), cleared: gone };
  if (verdict.result === 'fail' && !verdict.reasons.length) verdict.result = verdict.notes?.length ? 'ship-with-note' : 'pass';
  log(`autofix: ${record.fixed} fixed, ${record.notFixed} not, ${record.skipped} skipped, ${(record.ms / 1000).toFixed(0)} s, $${record.usd}`);
  return verdict;
}
