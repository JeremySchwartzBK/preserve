// Is the runtime AI answering? The first-copy fixer, the finding check and the Tour draft all call the AI from the
// runner. When the API key ran out of its monthly allowance (2026-12-19 to 12-21), every call failed, each copy simply
// went to review unfixed, and nobody was told for two and a half days. This reads the last day's finished copies and
// Tour drafts and says whether the AI's latest calls worked, when one last did, and what the API answered.
// Usage: node ai-health.mjs --db [--hours 24] [--json]     exit code 1 when the latest AI calls all failed
//   --db   read the database (SUPABASE_PROJECT_REF, as for platform/db.mjs)
import path from 'node:path';
import { uses, health } from '../platform/host/src/ai-health.js';
export { uses, health };

export async function fromDb(hours = 24) {
  const { target } = await import('../platform/db.mjs');
  const h = Math.max(1, Math.min(24 * 60, Math.round(+hours || 24)));
  const read = async (q) => { const rows = await target().run(q); const r = rows?.[0]?.r ?? rows; return typeof r === 'string' ? JSON.parse(r) : r || []; };
  const jobs = await read(`select coalesce(json_agg(json_build_object('at', finished_at, 'vetted', verdict->'info'->'vetted', 'autoFix', verdict->'info'->'autoFix') order by finished_at), '[]'::json) as r
    from copy_job where finished_at > now() - interval '${h} hours' and (verdict->'info' ? 'vetted' or verdict->'info' ? 'autoFix')`);
  // The Tour draft table came later than the copies: a database without it has no drafts.
  const drafts = await read(`select coalesce(json_agg(json_build_object('at', finished_at, 'state', state, 'error', error) order by finished_at), '[]'::json) as r
    from tour_draft where finished_at > now() - interval '${h} hours'`).catch(() => []);
  return { jobs, drafts };
}

if (process.argv[1] && path.resolve(process.argv[1]) === new URL(import.meta.url).pathname) {
  const a = process.argv.slice(2), i = a.indexOf('--hours'), hours = i >= 0 ? +a[i + 1] : 24;
  if (!a.includes('--db')) { console.error('Usage: node ai-health.mjs --db [--hours 24] [--json]'); process.exit(2); }
  const { jobs, drafts } = await fromDb(hours), r = health(jobs, drafts);
  console.log(a.includes('--json') ? JSON.stringify(r, null, 1) : `Last ${hours} hours. ${r.text}`);
  process.exit(r.state === 'down' ? 1 : 0);
}
