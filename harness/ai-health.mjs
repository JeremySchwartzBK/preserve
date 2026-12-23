// Is the runtime AI answering? The first-copy fixer, the finding check and the Tour draft all call the AI from the
// runner. When the API key ran out of its monthly allowance (2026-12-19 to 12-21), every call failed, each copy simply
// went to review unfixed, and nobody was told for two and a half days. This reads the last day's finished copies and
// Tour drafts and says whether the AI's latest calls worked, when one last did, and what the API answered.
// Usage: node ai-health.mjs --db [--hours 24] [--json]     exit code 1 when the latest AI calls all failed
//   --db   read the database (SUPABASE_PROJECT_REF, as for platform/db.mjs)
import path from 'node:path';

// An answer from the API that is no answer: its status and error, as our callers store it in place of a summary.
const API_ERROR = /^\s*(4\d\d|5\d\d)\b|usage limits|credit balance|invalid x-api-key|authentication_error|permission_error|rate_limit_error|overloaded_error|api_error/i;
const short = (s) => String(s || '').replace(/\s+/g, ' ').replace(/,?\s*"request_id".*$/, '').slice(0, 200);

// One record per piece of work that called the AI: { at, what, ok: calls answered, failed: calls refused, error }.
export function uses(jobs = [], drafts = []) {
  const out = [];
  for (const j of jobs) {
    const v = j.vetted, f = j.autoFix;
    if (v && ((v.looked || 0) + (v.errors || 0)) > 0) out.push({ at: j.at, what: 'finding check', ok: v.looked || 0, failed: v.errors || 0, error: v.errors && !v.looked ? 'the finding check got no answer' : null });
    if (f && Array.isArray(f.attempts) && f.attempts.length) {
      const bad = f.attempts.filter((a) => !a.kept && API_ERROR.test(a.summary || '') && !(a.usd > 0));
      out.push({ at: j.at, what: 'first-copy fixer', ok: f.attempts.length - bad.length, failed: bad.length, error: bad.length ? short(bad[0].summary) : null });
    }
  }
  for (const d of drafts) {
    if (d.state !== 'done' && d.state !== 'failed') continue;
    const bad = d.state === 'failed' && API_ERROR.test(d.error || '');
    if (d.state === 'failed' && !bad) continue;
    out.push({ at: d.at, what: 'Tour draft', ok: bad ? 0 : 1, failed: bad ? 1 : 0, error: bad ? short(d.error) : null });
  }
  return out.sort((a, b) => String(a.at).localeCompare(String(b.at)));
}

// down: the latest pieces of work that called the AI got no answer at all. ok: the latest one got answers.
// idle: nothing called the AI in the period (nothing to judge by).
export function health(jobs, drafts) {
  const u = uses(jobs, drafts);
  if (!u.length) return { state: 'idle', uses: 0, failedSince: null, lastWorked: null, error: null, text: 'No copy or Tour draft called the AI in this period, so there is nothing to judge by.' };
  const last = u[u.length - 1], worked = u.filter((x) => x.ok > 0), lastWorked = worked.length ? worked[worked.length - 1].at : null;
  const tail = []; for (let i = u.length - 1; i >= 0 && u[i].ok === 0 && u[i].failed > 0; i--) tail.unshift(u[i]);
  if (last.ok === 0 && last.failed > 0) {
    const error = tail.map((x) => x.error).filter((e) => e && !/got no answer$/.test(e)).pop() || last.error;
    return { state: 'down', uses: u.length, failedSince: tail[0].at, lastWorked, error,
      text: `The runtime AI is NOT answering: the last ${tail.length} piece(s) of work that called it got no answer, since ${tail[0].at}. ${lastWorked ? `It last worked at ${lastWorked}.` : 'It did not work once in this period.'} The API said: ${error}` };
  }
  const failed = u.filter((x) => x.failed > 0 && x.ok === 0).length;
  return { state: 'ok', uses: u.length, failedSince: null, lastWorked, error: null, text: `The runtime AI is answering: last worked at ${lastWorked} (${u.length} piece(s) of work called it${failed ? `, ${failed} earlier one(s) got no answer` : ''}).` };
}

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
