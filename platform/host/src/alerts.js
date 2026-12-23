import { health } from './ai-health.js';

// Alerts for the team (Jeremy, 2026-11-11: by email). Every 15 minutes the host looks for five things nobody would
// otherwise notice: a copy job that failed on our side, a job running far longer than usual (Jeremy, 2026-12-22: the
// app then tells the person we're looking into it), a queue that is backing up, a runner that won't start, and the
// runtime AI not answering (Jeremy, 2026-12-23: an exhausted AI allowance went unnoticed for two and a half days).
// One email covers whatever it finds; nothing found, nothing sent. Off until the secrets RESEND_API_KEY, ALERT_TO and
// ALERT_FROM are set on the host (the mail service needs a sending domain first).

// Failures that are the page's doing, not ours: the person is told why in the app, and there is nothing for us to fix.
export const NOT_OURS = ['not-supported', 'not-squarespace', 'page-unreachable', 'password-protected'];
export const WINDOW_MIN = 15;      // how often the check runs, and how far back it looks for failures
export const QUEUE_MAX_MIN = 15;   // a job waiting longer than this means the queue is backing up
export const SLOW_MIN = 60;        // minutes per page past which a job is running long (the app says so at 55, app.js LONG_MIN)
export const AI_HOURS = 24;        // how far back the AI check looks for work that called the AI
export const AI_REPEAT_MIN = 360;  // while the AI stays down, say so again this often

// One read-only query. The numbers and names in it are the constants above, never anything a person typed.
export const STATE_SQL = `select
  (select coalesce(jsonb_agg(jsonb_build_object('copy', copy_id, 'url', url, 'attempt', attempt,
      'why', left(coalesce(internal_error, error, ''), 300), 'log', verdict->>'log') order by finished_at), '[]'::jsonb)
    from copy_job where state = 'failed' and finished_at > now() - interval '${WINDOW_MIN} minutes'
      and coalesce(verdict->'reasons'->0->>'code', '') not in (${NOT_OURS.map((c) => `'${c}'`).join(', ')})) as failed,
  (select coalesce(jsonb_agg(jsonb_build_object('copy', j.copy_id, 'url', j.url, 'attempt', j.attempt, 'step', j.step,
      'min', (extract(epoch from now() - j.started_at) / 60)::int) order by j.started_at), '[]'::jsonb)
    from copy_job j join copy c on c.id = j.copy_id
    where j.state = 'working' and j.started_at <= now() - make_interval(mins => ${SLOW_MIN} * greatest(c.page_count, 1))
      and j.started_at > now() - make_interval(mins => ${SLOW_MIN} * greatest(c.page_count, 1) + ${WINDOW_MIN})) as slow,
  (select count(*)::int from copy_job where state = 'queued') as queued,
  (select coalesce(extract(epoch from now() - min(queued_at)) / 60, 0)::int from copy_job where state = 'queued') as oldest_min,
  (select count(*)::int from copy_job where state = 'working' and lease_until >= now()) as working,
  (select coalesce(jsonb_agg(jsonb_build_object('at', finished_at, 'vetted', verdict->'info'->'vetted', 'autoFix', verdict->'info'->'autoFix') order by finished_at), '[]'::jsonb)
    from copy_job where finished_at > now() - interval '${AI_HOURS} hours' and (verdict->'info' ? 'vetted' or verdict->'info' ? 'autoFix')) as ai_jobs,
  (select coalesce(jsonb_agg(jsonb_build_object('at', finished_at, 'state', state, 'error', error) order by finished_at), '[]'::jsonb)
    from tour_draft where finished_at > now() - interval '${AI_HOURS} hours') as ai_drafts`;
export const readState = async (db) => (await db.unsafe(STATE_SQL))[0];

// The AI check's verdict when it is worth an email: just after the AI stopped answering, then every AI_REPEAT_MIN while
// it stays down. null otherwise (answering, nothing called it, or already said recently).
export function aiDown(state, now = Date.now()) {
  if (!state.ai_jobs && !state.ai_drafts) return null;
  const h = health(state.ai_jobs || [], state.ai_drafts || []);
  if (h.state !== 'down') return null;
  const since = (now - Date.parse(h.failedSince)) / 60000;
  return since >= 0 && since % AI_REPEAT_MIN < WINDOW_MIN ? h : null;
}

// What to say, or null when all is well. state: readState's row; wakeError: why the runner didn't answer, if it didn't.
export function alertFor(state, wakeError = null, now = Date.now()) {
  const parts = [];
  const ai = aiDown(state, now);
  if (ai) parts.push(`${ai.text}\nCopies are still being made, but without AI fixing, AI checks or AI Tour drafts. For a usage limit or credit error: raise the limit or add credit in the Claude Console.`);
  const failed = state.failed || [];
  if (failed.length) {
    parts.push(`${failed.length} copy job${failed.length === 1 ? '' : 's'} failed on our side in the last ${WINDOW_MIN} minutes:\n` +
      failed.map((f) => `- ${f.copy} (round ${f.attempt}) ${f.url}\n  ${f.why || 'no cause recorded'}${f.log ? `\n  log: ${f.log}` : ''}`).join('\n'));
  }
  const slow = state.slow || [];
  if (slow.length) {
    parts.push(`${slow.length} copy job${slow.length === 1 ? ' is' : 's are'} taking longer than usual (each is reported once):\n` +
      slow.map((j) => `- ${j.copy} (round ${j.attempt}) ${j.url}\n  ${j.min} minutes so far, now at ${j.step || 'the start'}`).join('\n'));
  }
  if (state.oldest_min > QUEUE_MAX_MIN) {
    parts.push(`The queue is backing up: ${state.queued} job${state.queued === 1 ? '' : 's'} waiting, the oldest for ${state.oldest_min} minutes; ${state.working} being made now.`);
  }
  if (wakeError) parts.push(`The runner did not start when asked: ${String(wakeError).slice(0, 300)}`);
  if (!parts.length) return null;
  const what = [ai && 'AI not answering', failed.length && 'failed jobs', slow.length && 'running long', state.oldest_min > QUEUE_MAX_MIN && 'queue backing up', wakeError && 'runner not starting'].filter(Boolean).join(', ');
  return { subject: `Preserve alert: ${what}`, text: parts.join('\n\n') + '\n' };
}

export const alertsOn = (env) => !!(env.RESEND_API_KEY && env.ALERT_TO && env.ALERT_FROM);

export async function sendAlert(env, { subject, text }, fetcher = fetch) {
  const r = await fetcher('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({ from: env.ALERT_FROM, to: String(env.ALERT_TO).split(',').map((x) => x.trim()).filter(Boolean), subject, text }),
  });
  if (!r.ok) throw new Error(`alert email not sent: ${r.status} ${(await r.text()).slice(0, 200)}`);
}
