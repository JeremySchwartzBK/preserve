-- One ready email for Preserves made together (Jeremy, 2026-12-26): "Everyone should get an email when their Preserve
-- is ready. Doesn't matter logged in state. ... If a user has multiple Preserve going simultaneously, send a single
-- email once all of them are done or have timed out." Replaces ready_email_outbox (schema-email-start.sql).
-- - A studio's due Preserves wait while another of its new Preserves is still being made, at most
--   email_settings.ready_batch_wait_min after that one started: a stuck one never holds the rest for long. The email
--   then names it as still being made, and it gets its own email when it finishes.
-- - A new Preserve that failed is named in the same email as one that didn't work out (failed_emailed_at), so it never
--   gets the 14 days to accept, which count from ready_emailed_at (Jeremy, 2026-12-26; the payments thread's accept_by).
-- - Every Preserve one email covers gets the same ready_emailed_at, the time the send was accepted.
-- Safe to run again.

alter table copy add column if not exists failed_emailed_at timestamptz;
alter table email_settings add column if not exists ready_batch_wait_min int not null default 120;
-- Failures are named only for Preserves made after this is set (null: never), so turning it on doesn't email about
-- old failures.
alter table email_settings add column if not exists failed_emails_from timestamptz;

drop function if exists ready_email_outbox();
-- One row per Preserve to name in a ready email; rows with the same studio_id go in one email. kind: 'ready', 'failed'
-- (error: what the person is told in the app) or 'making' (still being made past the wait: named, not marked).
create function ready_email_outbox()
returns table (copy_id text, studio_id uuid, kind text, email text, person_name text, title text, url text, pages int,
               needs_account boolean, error text)
language sql stable security definer set search_path = public as $$
  with es as (select * from email_settings),
  fresh as (  -- new Preserves since the ready email was turned on, never one already emailed about
    select c.*, s.pending_email from copy c join studio s on s.id = c.studio_id, es
    where es.ready_emails_from is not null and c.created_at >= es.ready_emails_from
      and c.created_at > now() - interval '14 days'
      and c.ready_emailed_at is null and c.failed_emailed_at is null),
  due as (
    select f.*, case when f.status = 'failed' then 'failed' else 'ready' end as kind from fresh f
    cross join es
    where (f.status = 'review' and f.manual_review_at is null)
       or (f.status = 'failed' and es.failed_emails_from is not null and f.created_at >= es.failed_emails_from)),
  making as (  -- still being made for the first time
    select f.* from fresh f where f.status = 'processing'
      and not exists (select 1 from copy_job k where k.copy_id = f.id and k.attempt >= 2)),
  studios as (
    select d.studio_id from due d group by d.studio_id
    having not exists (select 1 from making m, es where m.studio_id = d.studio_id
                       and m.created_at > now() - make_interval(mins => es.ready_batch_wait_min))),
  rows as (
    select d.id, d.studio_id, d.kind, d.title, d.source_url, d.page_count, d.pending_email, d.created_at from due d
    where d.studio_id in (select studio_id from studios)
    union all
    select m.id, m.studio_id, 'making', m.title, m.source_url, m.page_count, m.pending_email, m.created_at from making m
    where m.studio_id in (select studio_id from studios))
  select r.id, r.studio_id, r.kind, coalesce(p.email, r.pending_email), p.name, r.title, r.source_url,
         coalesce(r.page_count, 1), p.id is null,
         case when r.kind = 'failed' then (select j.error from copy_job j where j.copy_id = r.id order by j.attempt desc limit 1) end
  from rows r
  left join lateral (select pp.id, pp.email, pp.name from studio_member m join person pp on pp.id = m.person_id
                     where m.studio_id = r.studio_id order by (m.role = 'owner') desc, m.created_at limit 1) p on true
  where coalesce(p.email, r.pending_email) is not null
    and coalesce(p.email, r.pending_email) !~* '@([^@]*\.)?example\.(com|org|net)$'  -- test accounts
  order by r.studio_id, r.created_at
  limit 100;
$$;

-- Marks with the send's own time, so every Preserve in one email has the same one.
create or replace function mark_ready_emailed(cid text, at timestamptz) returns void language sql security definer set search_path = public as $$
  update copy set ready_emailed_at = at where id = cid and ready_emailed_at is null;
$$;
create or replace function mark_failed_emailed(cid text, at timestamptz) returns void language sql security definer set search_path = public as $$
  update copy set failed_emailed_at = at where id = cid and failed_emailed_at is null;
$$;

revoke execute on function ready_email_outbox(), mark_ready_emailed(text, timestamptz), mark_failed_emailed(text, timestamptz)
  from public, anon, authenticated;
grant execute on function ready_email_outbox(), mark_ready_emailed(text, timestamptz), mark_failed_emailed(text, timestamptz)
  to preserve_runner;
