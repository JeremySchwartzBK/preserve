-- Pages made after the homepage, and the email that says they're ready. Follows schema-add-pages.sql.
--
-- 1. HOMEPAGE FIRST (Jeremy, 2026-12-29; two at a time picked 2026-12-30, changeable at go-live): the pages picked when a
--    Preserve is started are no longer made in the same run as its homepage. The first job makes the homepage and
--    review opens; the other pages are marked waiting and made by a pages job right after (runner.mjs runJob, then
--    runPagesJob, two pages side by side), as if they had been added during review. Accept waits for them.
--    pages_settings.home_first_from null keeps it off; on, it applies to Preserves started after that moment.
--
-- 2. "Your new pages are ready": an email each time pages finish being made for a Preserve in review (Jeremy, 2026-12-29:
-- always, even if they've already looked, so it's documented in their inbox). Follows schema-add-pages.sql: the pages
-- job (copy_job.kind 'pages') carries its own emailed_at, so each job emails once, and neither the "Preserve is ready"
-- email nor the 14 days (accept_by counts only kind 'copy' jobs) is touched by it. Wording: the Preserve emails doc,
-- "Your new pages are ready"; Jeremy approves changes there.
-- - Only once the Preserve's ready email has gone (a homepage-first Preserve hears about its homepage first), only
--   while it's in review and not with our team, and never for a job that finished more than a day ago.
-- - A job that made nothing says so: the Preserve is unchanged and those pages aren't charged.
-- - pages_emails_from null keeps it off. Safe to run again.

create table if not exists pages_settings (
  only_row boolean primary key default true check (only_row),
  home_first_from timestamptz        -- null: a Preserve's chosen pages are made with its homepage, as before
);
insert into pages_settings (only_row) values (true) on conflict do nothing;
alter table pages_settings enable row level security;
revoke all on pages_settings from public, anon, authenticated;

-- Whether this Preserve's chosen pages are made after its homepage (runner.mjs runJob asks before its first job).
create or replace function home_first(cid text) returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select s.home_first_from is not null and c.created_at >= s.home_first_from
                   from pages_settings s, copy c where c.id = cid), false);
$$;
revoke execute on function home_first(text) from public, anon, authenticated;
grant execute on function home_first(text) to preserve_runner;

alter table email_settings add column if not exists pages_emails_from timestamptz;

create or replace function pages_email_outbox()
returns table (job_id uuid, copy_id text, kind text, email text, person_name text, title text, url text,
               made text[], dropped text[], accept_by timestamptz, still_waiting int)
language sql stable security definer set search_path = public as $$
  select j.id, c.id, case when j.state = 'failed' then 'failed' else 'ready' end,
         p.email, p.name, c.title, c.source_url,
         coalesce((select array_agg(coalesce(nullif(g.title, ''), g.path) order by g.sort, g.created_at) from copy_page g
                   where g.copy_id = c.id and g.path in (select a->>'path' from jsonb_array_elements(coalesce(j.verdict->'added', '[]'::jsonb)) a)), '{}'),
         coalesce(j.pages_left_out, '{}'),
         c.accept_by,
         (select count(*)::int from copy_page g where g.copy_id = c.id and g.waiting)
  from copy_job j join copy c on c.id = j.copy_id join studio s on s.id = c.studio_id
  cross join email_settings es
  join lateral (select pp.email, pp.name from studio_member m join person pp on pp.id = m.person_id
                where m.studio_id = s.id order by (m.role = 'owner') desc, m.created_at limit 1) p on true
  where es.pages_emails_from is not null and j.kind = 'pages' and j.emailed_at is null
    and j.state in ('ready', 'failed')
    and j.finished_at >= es.pages_emails_from and j.finished_at > now() - interval '1 day'
    and c.ready_emailed_at is not null
    and c.status = 'review' and c.manual_review_at is null and c.live_version is null
    and p.email is not null and p.email !~* '@([^@]*\.)?example\.(com|org|net)$'  -- test accounts
  order by j.finished_at limit 20;
$$;

create or replace function mark_pages_emailed(jid uuid) returns void language sql security definer set search_path = public as $$
  update copy_job set emailed_at = now() where id = jid and kind = 'pages' and emailed_at is null;
$$;

-- How many of a Preserve's pages are still being made, for the ready email of a homepage-first Preserve ("your other
-- pages are still being made").
create or replace function copy_pages_waiting(cid text) returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from copy_page where copy_id = cid and waiting;
$$;

revoke execute on function pages_email_outbox(), mark_pages_emailed(uuid), copy_pages_waiting(text) from public, anon, authenticated;
grant execute on function pages_email_outbox(), mark_pages_emailed(uuid), copy_pages_waiting(text) to preserve_runner;
