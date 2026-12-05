// What our rules did on one copy, and a way to leave rules out while looking for the one at fault (pipeline review,
// 2026-12-03: with some ninety fixes in, "which rule did this?" had no quick answer).
//
// The record (rulesRecord, kept in the verdict as info.rules, so it is stored with every copy job):
//   capture  what each recording at capture found, per layout, as a count (capture-info.json)
//   failed   recordings that stopped with an error, with the error (a recording that fails is not "found nothing")
//   scripts  our own scripts in the finished copy (their preserve-… ids), per layout
//   marks    how many parts of the finished copy carry each of our markers (data-pv-…), per layout
//   off      the rules left out for this copy, if any
// Nothing here needs a line per rule: a new recording, script or marker shows up by itself.
//
// The switch: PRESERVE_OFF, a comma-separated list. A capture recording goes by its name in the record
// (scrollLinked, blockHovers, …) and is skipped; one of our scripts goes by its id (preserve-trail, …) and is taken out
// of the finished copy before the quality check. For finding a cause, never for leaving on: a copy made with rules
// off says so in its record.
import fs from 'node:fs';
import path from 'node:path';

const offList = () => (process.env.PRESERVE_OFF || '').split(',').map((s) => s.trim()).filter(Boolean);
export const ruleOff = (name) => offList().includes(name);

// The finished page without the scripts that are switched off.
export function stripOff(html) {
  const off = offList().filter((n) => n.startsWith('preserve-'));
  if (!off.length) return html;
  return html.replace(/<script\b[^>]*\bid="(preserve-[\w-]+)"[^>]*>[\s\S]*?<\/script>/g, (m, id) => (off.includes(id) ? '' : m));
}

// How much one recording found: a count, whatever shape it reports in.
function count(v) {
  if (v == null || v === false) return 0;
  if (typeof v === 'number') return v;
  if (v === true) return 1;
  if (Array.isArray(v)) return v.length;
  if (typeof v === 'object') return Object.values(v).reduce((n, x) => n + (typeof x === 'number' ? x : Array.isArray(x) ? x.length : 0), 0);
  return 0;
}
const LAYOUTS = ['desktop', 'mobile'];
// Kept in the capture's notes but not a recording of ours.
const NOT_RULES = new Set(['url', 'finalUrl', 'status', 'errors', 'inlineScripts', 'scripts', 'generator', 'templateHints', 'fontSamples']);

export function rulesRecord(siteDir, copyDir) {
  const rec = { capture: {}, failed: [], scripts: {}, marks: {} };
  let info = {};
  try { info = JSON.parse(fs.readFileSync(path.join(siteDir, 'capture-info.json'), 'utf8')); } catch {}
  for (const [name, v] of Object.entries(info)) {
    if (NOT_RULES.has(name)) continue;
    const perLayout = v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length && Object.keys(v).every((k) => LAYOUTS.includes(k));
    const parts = perLayout ? Object.entries(v) : [['all', v]];
    for (const [layout, x] of parts) {
      if (x && typeof x === 'object' && typeof x.error === 'string') { rec.failed.push(`${name} (${layout}): ${x.error.slice(0, 200)}`); continue; }
      const n = count(x);
      if (n) (rec.capture[name] ||= {})[layout] = n;
    }
  }
  for (const layout of LAYOUTS) {
    let html = '';
    try { html = fs.readFileSync(path.join(copyDir, `${layout}.html`), 'utf8'); } catch { continue; }
    for (const m of html.matchAll(/<script\b[^>]*\bid="(preserve-[\w-]+)"/g)) { const a = (rec.scripts[m[1]] ||= []); if (!a.includes(layout)) a.push(layout); }
    // Markers on elements only: our scripts' own text mentions the same names.
    const tags = html.replace(/<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>/g, '');
    for (const tag of tags.matchAll(/<[a-zA-Z][^>]*>/g)) for (const m of new Set([...tag[0].matchAll(/\s(data-pv-[\w-]+)(?=[\s=>])/g)].map((x) => x[1]))) { const o = (rec.marks[m] ||= {}); o[layout] = (o[layout] || 0) + 1; }
  }
  const off = offList();
  if (off.length) rec.off = off;
  return rec;
}

// node rules.mjs <work>/<id> <copyDir>: print the record of a job already made.
if (import.meta.url === `file://${process.argv[1]}`) console.log(JSON.stringify(rulesRecord(process.argv[2], process.argv[3]), null, 1));
