// Request Manual Review (Jeremy, 2026-12-03: "send an email and log it as a case in an Airtable base"). The app's
// request_manual_review sets copy.manual_review_at; the minute check here posts each new request to an Airtable
// automation's webhook (secret MANUAL_REVIEW_HOOK). The automation logs the case in the "Preserve Manual Reviews" base
// and emails the team. Once Airtable has it, copy.manual_review_logged_at is set so it is sent only once; a failed post
// is tried again the next minute. Off until the secret is set.

export const UPDATE_HOURS = 72;   // the promise in the app: an update within 72 hours

export const manualReviewOn = (env) => !!env.MANUAL_REVIEW_HOOK;

// Requests not yet logged, with what the team needs to start: who asked, the site, and the issues called not fixed
// (last round's suspected issues are closed rows by then, so closed findings count).
export const PENDING_SQL = `select c.id, coalesce(c.title, c.source_url) as title, c.source_url, c.manual_review_at,
    (select u.email from auth.users u where u.id = c.manual_review_by) as email,
    (select greatest(count(*) - 1, 0)::int from copy_job j where j.copy_id = c.id) as rounds,
    (select coalesce(jsonb_agg(jsonb_build_object('kind', p.kind, 'body', p.body, 'layout', p.layout) order by p.kind desc, p.created_at), '[]'::jsonb)
       from copy_pin p where p.copy_id = c.id and p.meta->>'outcome' = 'not-fixed' and (p.resolved_at is null or p.kind = 'finding')) as issues
  from copy c where c.manual_review_at is not null and c.manual_review_logged_at is null and c.status = 'review'
  order by c.manual_review_at limit 20`;

// The webhook's body. Field names match the automation's captured sample; change both together.
export function caseFor(r, appBase = 'https://app.preserve.studio') {
  const at = new Date(r.manual_review_at);
  const issues = (r.issues || []).map((p) => `- ${p.kind === 'issue' ? 'Their pin' : 'Our check'}: ${p.body}${p.layout ? ` (${p.layout === 'mobile' ? 'phone' : p.layout})` : ''}`).join('\n');
  return {
    preserve: r.title, preserve_id: r.id, site: r.source_url, requested_by: r.email || '',
    requested_at: at.toISOString(), due_at: new Date(at.getTime() + UPDATE_HOURS * 3600e3).toISOString(),
    rounds: r.rounds ?? 0, issues: issues || '(none listed)', app_link: `${appBase}/#/copy/${r.id}`,
  };
}

export async function logManualReviews(env, db, fetcher = fetch) {
  const rows = await db.unsafe(PENDING_SQL);
  for (const r of rows) {
    const res = await fetcher(env.MANUAL_REVIEW_HOOK, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(caseFor(r)) });
    if (!res.ok) { console.error(`manual review ${r.id} not logged: ${res.status} ${(await res.text()).slice(0, 200)}`); continue; }
    await db`update copy set manual_review_logged_at = now() where id = ${r.id}`;
    console.log('manual review logged', r.id);
  }
  return rows.length;
}
