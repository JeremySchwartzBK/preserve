// The cause list: fixes refinement wrote for single Preserves (fix-pins.mjs), counted by cause across Preserves, so
// that a cause in our shared code becomes a shared fix (Jeremy, 2026-12-02: a fix is first applied to the Preserve
// that had the issue, and joins the code every Preserve uses only after his review).
//
// Every attempt records its cause (fix-pins.mjs: where, part, what, general, and which of our own scripts its edits
// changed). This file reads the attempts, groups them, and says for each group what happens next:
//   draft   a shared fix should be drafted now: the cause is in our shared code and at least one Preserve's fix was
//           kept by the check, or the same cause was seen on --min-sites sites, or a fix was adapted from an earlier one
//   gap     the cause is in our shared code but no attempt could fix it locally: it goes on the gap list as it is
//   watch   the cause looks specific to one site (the owner's code, or general: false) and was seen on one site
//   back    a shared fix was merged for this cause, and it was seen again on a copy made after that
//   solved  every sighting is covered by a merged shared fix (fix-causes-solved.json)
// It drafts nothing itself. The session that drafts shared fixes reads this list (SHARED-FIXES.md), and each shared
// fix's pull request adds its entry to fix-causes-solved.json, so merging the fix is what closes the cause.
//
// Usage: node fix-causes.mjs [--db] [--results <dir>]... [--min-sites N] [--json] [--fixes] [--all]
//   --db             attempts saved in the database, by refinements (on pins) and by the first copy's own fixer (on
//                    the job) (SUPABASE_PROJECT_REF, as for platform/db.mjs)
//   --results <dir>  try-fix-pin.mjs result files (*result.json); causes.json there may add { "<name>": { site, cause } }
//   --fixes          include each kept fix's code, as a worked example for the shared fix
//   --all            also list solved groups and attempts whose cause was not found
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanCause } from './fix-pins.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SHARED = ['our-script', 'our-styles', 'capture', 'no-stand-in'];
const slug = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return String(u || '?'); } };

// One group per cause. When the fix changed one of our own scripts, that script is the cause's name whatever the model
// called it: what was edited is a fact, the model's label is an opinion.
export function keyOf(cause) {
  if (!cause) return null;
  if (cause.where === 'not-found') return 'not-found';
  const t = (cause.touched || []).filter((x) => /^preserve-/.test(x));
  if (t.length) return 'our-script:' + t.join('+');
  if (cause.where === 'our-script' && /^preserve-[a-z0-9-]+$/.test(cause.part)) return 'our-script:' + cause.part;
  return `${cause.where}:${slug(cause.part) || slug(cause.what)}`;
}

// sightings: [{ id, site, at, kept, note, summary, cause, fix?, layout?, block?, status? }]
// solved: [{ key, pr, since, covers: [sighting ids], what }]
export function group(sightings, solved = [], { minSites = 2 } = {}) {
  const groups = new Map();
  let notFound = 0, unlabelled = 0;
  // A fix that was adapted from an earlier one (same_as) belongs to that fix's group, whatever its own words say.
  const byId = new Map(sightings.map((s) => [s.id, s]));
  const keyFor = (s, seen = new Set()) => { const e = s.cause?.same_as && !seen.has(s.id) ? byId.get(s.cause.same_as) : null; return e ? keyFor(e, seen.add(s.id)) || keyOf(s.cause) : keyOf(s.cause); };
  for (const s of sightings) {
    const key = keyFor(s);
    if (!key) { unlabelled++; continue; }
    if (key === 'not-found') { notFound++; continue; }
    if (!groups.has(key)) groups.set(key, { key, sightings: [] });
    groups.get(key).sightings.push(s);
  }
  const out = [];
  for (const g of groups.values()) {
    const fixes = solved.filter((x) => x.key === g.key);
    const covered = new Set(fixes.flatMap((x) => x.covers || []));
    const since = fixes.map((x) => x.since).filter(Boolean).sort()[0];
    for (const s of g.sightings) s.state = covered.has(s.id) ? 'covered' : since && s.at && s.at > since ? 'after' : 'open';
    const open = g.sightings.filter((s) => s.state !== 'covered');
    const sites = new Set(open.map((s) => s.site)), kept = open.filter((s) => s.kept);
    const shared = open.some((s) => SHARED.includes(s.cause.where) && s.cause.general !== false) || g.key.startsWith('our-script:');
    g.sites = sites.size; g.kept = kept.length; g.prs = fixes.map((x) => x.pr).filter(Boolean);
    g.next = !open.length ? 'solved'
      : open.some((s) => s.state === 'after') ? 'back'
      : (shared && kept.length) || sites.size >= minSites || open.some((s) => s.cause.same_as) ? 'draft'
      : shared ? 'gap' : 'watch';
    out.push(g);
  }
  const rank = { back: 0, draft: 1, gap: 2, watch: 3, solved: 4 };
  out.sort((a, b) => rank[a.next] - rank[b.next] || b.sites - a.sites || b.kept - a.kept || a.key.localeCompare(b.key));
  return { groups: out, notFound, unlabelled };
}

export function fromResults(dir) {
  const extra = fs.existsSync(path.join(dir, 'causes.json')) ? JSON.parse(fs.readFileSync(path.join(dir, 'causes.json'), 'utf8')) : {};
  return fs.readdirSync(dir).filter((f) => /result\.json$/.test(f)).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).map((f) => {
    const r = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')), name = f.replace(/-?result\.json$/, '') || path.basename(dir), x = extra[name] || {};
    const cause = r.cause || (x.cause ? { ...cleanCause(x.cause), touched: x.cause.touched || [] } : null);
    return { id: `${path.basename(dir)}:${name}`, site: x.site || '?', at: x.at || null, kept: !!r.kept, note: r.note, summary: r.summary, layout: r.layout, block: r.blockId, cause, fix: r.fix || null };
  });
}

export async function fromDb() {
  const { target } = await import('../platform/db.mjs');
  const rows = await target().run(`select coalesce(json_agg(json_build_object('id', p.id, 'url', c.source_url, 'status', c.status, 'kind', p.kind, 'block', p.block_id,
    'layout', p.layout, 'note', p.body, 'at', p.created_at, 'fix', p.meta->'fix', 'round', p.meta->'fix_round') order by p.created_at), '[]'::json) as r
    from copy_pin p join copy c on c.id = p.copy_id where p.meta ? 'fix_round'`);
  const list = rows?.[0]?.r ?? rows;
  const pins = (typeof list === 'string' ? JSON.parse(list) : list).filter((r) => !r.round?.reapplied).map((r) => ({
    id: `pin:${r.id}`, site: host(r.url), at: r.at, status: r.status, kept: !!(r.fix && r.round?.kept), note: r.note, summary: r.round?.summary || r.fix?.summary || r.round?.error || null,
    layout: r.layout, block: r.block, cause: r.fix?.cause || r.round?.cause || null, fix: r.fix || null,
  }));
  // Fixes the first copy made by itself, before anyone reviewed it (autofix.mjs): each try is kept with its cause in the
  // job's own record, not on a pin, so this list never saw them. By 2026-12-21 the first copy had kept 26 fixes, 14 of
  // them for faults in our own scripts or styles, and none had reached a shared fix this way.
  const jobs = await target().run(`select coalesce(json_agg(json_build_object('id', j.id, 'url', coalesce(j.url, c.source_url), 'status', c.status, 'at', j.finished_at,
    'attempts', j.verdict->'info'->'autoFix'->'attempts') order by j.finished_at), '[]'::json) as r
    from copy_job j join copy c on c.id = j.copy_id where jsonb_typeof(j.verdict->'info'->'autoFix'->'attempts') = 'array'`);
  const jl = jobs?.[0]?.r ?? jobs;
  return [...pins, ...firstCopy(typeof jl === 'string' ? JSON.parse(jl) : jl)];
}

// jobs: [{ id, url, status, at, attempts: [{ code, block, layout, kept, summary, why, cause }] }] -> sightings. A try
// with no cause said nothing about why (most are calls the AI never answered) and is left out.
export function firstCopy(jobs = []) {
  const out = [];
  for (const j of jobs) (j.attempts || []).forEach((a, i) => {
    if (!a || !a.cause || !a.cause.where) return;
    out.push({ id: `first:${j.id}:${i}`, site: host(j.url), at: j.at, status: j.status, kept: !!a.kept, note: a.code ? `first copy, finding ${a.code}` : 'first copy',
      summary: a.summary || a.why || null, layout: a.layout || null, block: a.block || null, cause: a.cause, fix: null });
  });
  return out;
}

const NEXT = { back: 'SEEN AGAIN after a shared fix', draft: 'Draft a shared fix', gap: 'Gap: no local fix worked', watch: 'Watch (one site so far)', solved: 'Solved' };
export function report({ groups, notFound, unlabelled }, { fixes = false, all = false } = {}) {
  const L = [];
  for (const g of groups) {
    if (g.next === 'solved' && !all) continue;
    L.push(`## ${g.key}`, `${NEXT[g.next]}. ${g.sites} site${g.sites === 1 ? '' : 's'}, ${g.kept} kept fix${g.kept === 1 ? '' : 'es'}${g.prs.length ? `; shared fix: ${g.prs.map((p) => '#' + p).join(', ')}` : ''}.`, '');
    for (const s of g.sightings) {
      if (s.state === 'covered' && !all) continue;
      L.push(`- ${s.id} · ${s.site} · ${s.layout || '?'} · ${s.kept ? 'fix kept' : 'not fixed'}${s.state === 'covered' ? ' · covered' : s.state === 'after' ? ' · after the shared fix' : ''}`,
        `  - Cause (${s.cause.where}, ${s.cause.part}${s.cause.general === false ? ', this site only' : ''}${s.cause.same_as ? ', adapted from ' + s.cause.same_as : ''}): ${s.cause.what}`,
        `  - Note: ${s.note || ''}`, `  - What was done: ${s.summary || ''}`);
      if (fixes && s.fix) L.push('', '```json', JSON.stringify({ edits: s.fix.edits, adds: s.fix.adds }, null, 1), '```');
    }
    L.push('');
  }
  const left = groups.filter((g) => g.next !== 'solved');
  const count = (n) => left.filter((g) => g.next === n).length;
  L.unshift(`# Cause list`, '', `${left.length} open cause${left.length === 1 ? '' : 's'}: ${count('back')} seen again, ${count('draft')} to draft, ${count('gap')} gaps, ${count('watch')} to watch. ${groups.length - left.length} solved. ${notFound} attempt${notFound === 1 ? '' : 's'} where the difference wasn't found, ${unlabelled} without a recorded cause.`, '');
  return L.join('\n');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const a = process.argv.slice(2), has = (f) => a.includes(f), val = (f) => a.flatMap((x, i) => (x === f && a[i + 1] ? [a[i + 1]] : []));
  let sightings = [];
  for (const d of val('--results')) sightings.push(...fromResults(d));
  if (has('--db')) sightings.push(...await fromDb());
  const solvedFile = path.join(HERE, 'fix-causes-solved.json');
  const solved = fs.existsSync(solvedFile) ? JSON.parse(fs.readFileSync(solvedFile, 'utf8')) : [];
  const g = group(sightings, solved, { minSites: +(val('--min-sites')[0] || 2) });
  if (has('--json')) console.log(JSON.stringify(has('--fixes') ? g : { ...g, groups: g.groups.map((x) => ({ ...x, sightings: x.sightings.map(({ fix, ...s }) => s) })) }, null, 1));
  else console.log(report(g, { fixes: has('--fixes'), all: has('--all') }));
}
