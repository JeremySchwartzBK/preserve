-- An email each time a refinement finishes (Jeremy, 2026-12-23), beside the one "Preserve is ready" email
-- (schema-email-start.sql). Wording: the Preserve emails doc, "Your refinement is ready" and "This refinement didn't
-- finish"; Jeremy approves changes there.
-- - Each refinement round is its own copy_job (attempt 2 and up), so the round carries its own emailed_at: every round
--   emails once, and the first copy's ready email is untouched.
-- - Only the newest round of a Preserve, only once it is back in review, and never while our team has it
--   (manual_review_at: the team writes to them itself). A round that finished more than a day ago is never sent, so
--   turning it on, or our team handing a Preserve back, doesn't email about old rounds.
-- - refine_emails_from null keeps it off. Safe to run again.

alter table email_settings add column if not exists refine_emails_from timestamptz;
alter table copy_job add column if not exists emailed_at timestamptz;

-- Refinement emails to send. kind 'ready' (fixed and open list the issues it worked on, as review shows them:
-- "Appear fixed" / "Do not appear fixed") or 'failed' (it stopped on our side; review says we're investigating).
create or replace function refine_email_outbox()
returns table (job_id uuid, copy_id text, kind text, round int, email text, person_name text, title text, url text,
               fixed text[], open text[])
language sql stable security definer set search_path = public as $$
  select j.id, c.id, case when j.state = 'failed' then 'failed' else 'ready' end, j.attempt - 1,
         p.email, p.name, c.title, c.source_url,
         coalesce((select array_agg(left(x.body, 140) order by x.created_at) from copy_pin x
                   where x.copy_id = c.id and x.resolved_at is null and (x.meta->>'round_version')::int = j.version
                     and x.meta->>'round_result' = 'looks-fixed'), '{}'),
         coalesce((select array_agg(left(x.body, 140) order by x.created_at) from copy_pin x
                   where x.copy_id = c.id and x.resolved_at is null and (x.meta->>'round_version')::int = j.version
                     and x.meta->>'round_result' in ('still-different', 'not-found', 'no-live-block')), '{}')
  from copy_job j join copy c on c.id = j.copy_id join studio s on s.id = c.studio_id
  cross join email_settings es
  join lateral (select pp.email, pp.name from studio_member m join person pp on pp.id = m.person_id
                where m.studio_id = s.id order by (m.role = 'owner') desc, m.created_at limit 1) p on true
  where es.refine_emails_from is not null and j.attempt >= 2 and j.emailed_at is null
    and j.state in ('ready', 'needs-review', 'failed')
    and j.finished_at >= es.refine_emails_from and j.finished_at > now() - interval '1 day'
    and j.attempt = (select max(k.attempt) from copy_job k where k.copy_id = c.id)
    and c.status = 'review' and c.manual_review_at is null
    and p.email is not null and p.email !~* '@([^@]*\.)?example\.(com|org|net)$'  -- test accounts
  order by j.finished_at limit 20;
$$;

create or replace function mark_refine_emailed(jid uuid) returns void language sql security definer set search_path = public as $$
  update copy_job set emailed_at = now() where id = jid and emailed_at is null;
$$;

revoke execute on function refine_email_outbox(), mark_refine_emailed(uuid) from public, anon, authenticated;
grant execute on function refine_email_outbox(), mark_refine_emailed(uuid) to preserve_runner;
