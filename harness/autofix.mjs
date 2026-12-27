// Part C of the first-time-right plan (Jeremy, 2026-12-07; widened 2026-12-15): before the person's first review, the
// first copy runs refinement's own fix step (fix-pins.mjs) on what the check found, so the person sees fewer findings.
//
// At first only four kinds people had always confirmed were tried. In production that was 3 tries in 55 first copies:
// 21 of 26 flagged copies had none of the four kinds (Dec 15 count). Jeremy's yes that day: try every finding, page-wide
// ones too. A fix is only kept when the fixer says it matches and the spot measures no further from the live page
// (fix-pins.mjs), so a wrong try costs time and money, not quality. Left out: findings the AI's look called a false
// alarm, quiet ones, and kinds that are not about how the copy looks next to the live page (SELF_KINDS: leftovers in
// the files), which a fix to the look cannot answer.
//
// Limits per Preserve page: at most 10 findings, about 15 minutes added and about $1.50 of AI. A fix that isn't kept
// leaves the copy as it was and the finding shows at review as usual; what was tried rides on the finding, so a later
// refinement tries something else.
//
// A finding that was fixed is taken out of the verdict and kept under reason.autoFixed, and verdict.info.autoFix records
// every attempt (what, kept or not, time, cost), so we can count how many fixes a Preserve typically gets.
// Off unless PRESERVE_AUTOFIX=on (and the fix step itself is on: fix-pins.mjs fixEnabled). Never throws.
import { fixPins, fixEnabled, usdOf } from './fix-pins.mjs';
import { substituteFonts } from './ai-vet.mjs';
import { ruleOff } from './rules.mjs';

// Tried first: the kinds people have always confirmed.
export const CONFIDENT = new Set(['broken-images', 'drag-lost', 'dropdown-broken', 'gallery-does-not-autoplay']);
// Not about the look next to the live page: leftovers in the copy's files. (own-stylesheet-mismatch and breaks-on-resize
// were here until Dec 16: faults of our own pipeline. Jeremy's yes: the fixer may try them on that one Preserve.)
export const SELF_KINDS = new Set(['squarespace-styles-left', 'squarespace-addresses-left', 'capture-addresses-left', 'outside-requests', 'replica-notice-missing', 'buy-button-no-note']);
export const LIMITS = { findings: 10, ms: 15 * 60e3, usd: 1.5 };
// Each try's share of the time left is at least this (Dec 16: raised from 2 minutes; two tries ran out of their share).
export const MIN_TRY_MS = 150e3;
export const autoFixOn = () => process.env.PRESERVE_AUTOFIX === 'on' && fixEnabled();

export { usdOf }; // list prices, kept with the fix step (fix-pins.mjs), which stops a try at what is left of the limit

// What gets a try, as [finding, spot]: every finding about the look, one try per issue (the same kind on the same block
// in the other layout is the same issue). A finding with no block of its own is about the page as a whole and gets one
// try with spot null. Confident kinds go first, then other findings on a block, then page-wide ones, so the limits cut
// the least sure tries.
const layoutOf = (r) => /^\s*(mobile|phone)\b/i.test(r.detail || '') ? 'mobile' : 'desktop';
// On a refinement (make-copy.mjs) `pinned` holds the blocks the person's pins are on: those have had their own fix step
// (fix-pins.mjs) and are left out here, so only what the check found elsewhere gets a try.
export function pickSpots(verdict, max = LIMITS.findings, pinned = []) {
  const sure = [], onBlock = [], wide = [], pins = new Set(pinned.filter(Boolean));
  for (const r of verdict?.reasons || []) {
    if (SELF_KINDS.has(r.code) || r.quiet) continue;
    const spots = r.spots || [], live = spots.filter((s) => s.vet?.verdict !== 'false-alarm');
    if (spots.length && !live.length) continue;
    const list = CONFIDENT.has(r.code) ? sure : onBlock;
    for (const s of live) {
      if (!s.blockId || pins.has(s.blockId)) continue;
      if ([...sure, ...onBlock].some(([rr, o]) => rr.code === r.code && o.blockId === s.blockId)) continue;
      list.push([r, s]);
    }
    if (!live.some((s) => s.blockId)) wide.push([r, null]);
  }
  return [...sure, ...onBlock, ...wide].slice(0, max);
}

export async function autoFix(verdict, { liveUrl, copyDir, dir, log = () => {}, limits = LIMITS, fixer = fixPins, client = null, force = false, savedPages = [], pinned = [] }) {
  if (!force && !autoFixOn()) return verdict;
  if (!verdict?.reasons?.length) return verdict;
  const todo = pickSpots(verdict, limits.findings, pinned);
  if (!todo.length) return verdict;
  const subs = substituteFonts(verdict);
  // The fixer's own deadline leaves room for its closing comparison of a fix the model says matches (about 30 s), so
  // the whole step stays within the time limit.
  const t0 = Date.now(), deadline = t0 + limits.ms, fixBy = deadline - Math.min(30e3, limits.ms / 4), record = { tried: 0, fixed: 0, notFixed: 0, skipped: 0, ms: 0, usd: 0, attempts: [] };
  for (const [i, [r, s]] of todo.entries()) {
    if (Date.now() >= fixBy || record.usd >= limits.usd) { record.skipped++; continue; }
    record.tried++;
    // Each try gets its share of the time left (MIN_TRY_MS at least), so one hard finding doesn't use up every other's.
    const tryBy = Math.min(fixBy, Date.now() + Math.round(Math.max(MIN_TRY_MS, (fixBy - Date.now()) / (todo.length - i))));
    const pin = { block_id: s?.blockId || null, layout: s?.layout || (r.spots || [])[0]?.layout || layoutOf(r), body: s?.vet?.say || r.detail || r.code, code: r.code, from: 'check', ...(subs.length ? { substitutes: subs } : {}) };
    let res;
    try { [res] = await fixer([pin], { liveUrl, copyDir, dir: `${dir}/${record.tried}`, log: (m) => log(`autofix ${record.tried}: ${m}`), deadline: tryBy, client, savedPages, ...(ruleOff('autoFixTryUsd') ? {} : { maxUsd: limits.usd - record.usd }) }); }
    catch (e) { res = { fixed: { error: String(e.message || e).split('\n')[0].slice(0, 200) } }; }
    const f = res?.fixed || {}, usd = usdOf(f.tokens);
    record.usd += usd;
    const kept = !!(res?.fix && f.kept);
    record[kept ? 'fixed' : 'notFixed']++;
    record.attempts.push({ code: r.code, block: pin.block_id, layout: pin.layout, kept, summary: f.summary || f.error || null, why: f.why || null, cause: f.cause || null, turns: f.turns ?? null, ms: f.ms ?? null, usd: +usd.toFixed(3) });
    // The same issue on the other layout is the same block: the fix covers it too (it may change both page files).
    // A page-wide try answers for the whole finding: its spots (none of them on a block) and the finding itself.
    const mark = (x) => {
      if (kept) x.autoFixed = { summary: f.summary, fix: res.fix };
      else if (f.summary || f.tried_code || f.error) x.autoTry = { summary: f.summary || f.error || '', why: f.why || null, code: f.tried_code || null };
    };
    for (const twin of (r.spots || []).filter((x) => (s ? x.blockId === s.blockId : !x.blockId))) mark(twin);
    if (!s) { const w = {}; mark(w); if (w.autoFixed) r.wideFixed = w.autoFixed; else if (w.autoTry) r.autoTry = w.autoTry; }
  }
  record.ms = Date.now() - t0; record.usd = +record.usd.toFixed(3);
  // A fixed spot no longer holds the copy back, as with a false alarm (ai-vet.mjs); it stays on record under autoFixed.
  for (const r of verdict.reasons) {
    const done = (r.spots || []).filter((s) => s.autoFixed);
    if (r.wideFixed && !done.length) done.push({ layout: layoutOf(r), autoFixed: r.wideFixed });
    delete r.wideFixed;
    if (!done.length) continue;
    r.autoFixed = [...(r.autoFixed || []), ...done];
    if (r.spots) r.spots = r.spots.filter((s) => !s.autoFixed);
  }
  const gone = verdict.reasons.filter((r) => r.autoFixed?.length && !r.spots?.length);
  verdict.reasons = verdict.reasons.filter((r) => !gone.includes(r));
  (verdict.info ||= {}).autoFix = { ...record, limits, clearedKinds: gone.map((r) => r.code), cleared: gone };
  if (verdict.result === 'fail' && !verdict.reasons.length) verdict.result = verdict.notes?.length ? 'ship-with-note' : 'pass';
  log(`autofix: ${record.fixed} fixed, ${record.notFixed} not, ${record.skipped} skipped, ${(record.ms / 1000).toFixed(0)} s, $${record.usd}`);
  return verdict;
}
