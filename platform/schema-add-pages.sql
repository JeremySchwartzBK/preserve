-- Adding pages during review (Jeremy, 2026-12-29, thread "Add pages while reviewing a Preserve"). Before Accept, the
-- person reviewing a Preserve can pick more pages of the same site, and they join the same Preserve: same link, Tour,
-- Team and Accept. This replaces the December 7 rule that pages could only be chosen before the Preserve started.
-- Pages added later are captured at a later moment than the rest; within the days before Accept that is fine (his
-- call). Accepted Preserves still never change.
--
-- How it works:
--   - add_copy_pages() adds the pages as copy_page rows marked waiting, and queues a pages job (copy_job.kind
--     'pages', attempt 0, so the "latest round" everything else looks for is never one of these).
--   - The runner makes only the waiting pages, carries every page already in the Preserve into the next version as it
--     is, wires up the links between all of them again, and adds the new pages' findings (runner.mjs runPagesJob).
--     A page that can't be made is taken out again, and the job says so.
--   - One job per Preserve at a time: a pages job waits for a refinement, and the other way round.
--   - Review carries on meanwhile; Accept and checkout wait until no page is waiting (offer_open below).
--   - Limits (Jeremy, 2026-12-29): the studio's page allowance counts pages chosen at the start and later alike; pages
--     only from the same site; signed-in members only, so a Preserve made for someone (the portfolio audit) can have
--     pages added once they've claimed it; once Accept is paid for, not while three other Preserves wait unpaid.
--   - 14 days to accept still count from the first ready email, and a pages job's email never restarts them. Pages
--     added in the last three days before the deadline add three days to it, once (copy.pages_late_at).
-- Safe to run more than once.

alter table copy_job add column if not exists kind text not null default 'copy';
alter table copy_job drop constraint if exists copy_job_kind_check;
alter table copy_job add constraint copy_job_kind_check check (kind in ('copy', 'pages'));
alter table copy_job drop constraint if exists copy_job_attempt_check;
alter table copy_job add constraint copy_job_attempt_check check ((kind = 'copy' and attempt between 1 and 21) or (kind = 'pages' and attempt = 0));

-- The pages a pages job couldn't make (their paths), for the app to say so; the reasons stay in the verdict, for us.
alter table copy_job add column if not exists pages_left_out text[];
grant select (kind, pages_left_out) on copy_job to authenticated;

alter table copy_page add column if not exists waiting boolean not null default false;   -- added in review, not made yet
alter table copy add column if not exists pages_late_at timestamptz;                     -- pages added in the last three days

-- The job takes the waiting pages when it starts; every page waiting then gets made, however many requests added them.
create or replace function add_copy_pages(cid text, pages text[]) returns int language plpgsql security definer set search_path = public as $$
declare c copy; s studio; u text; p text; h text; home text; n int := 0;
begin
  select * into c from copy where id = cid and is_member(studio_id);
  if c.id is null then raise exception 'not-found'; end if;
  -- The studio's row first, so two requests at once can't both take the last of the allowance.
  select * into s from studio where id = c.studio_id for update;
  select * into c from copy where id = cid for update;
  if c.live_version is not null then raise exception 'accepted'; end if;
  if c.status not in ('review', 'processing') or not exists (select 1 from copy_version v where v.copy_id = cid) then raise exception 'not-in-review'; end if;
  if c.manual_review_at is not null then raise exception 'with-our-team'; end if;
  if c.accept_by is not null and c.accept_by <= now() then raise exception 'offer-ended'; end if;
  if paying() and (select count(*) from copy o where o.studio_id = s.id and o.id <> cid and o.status = 'review' and o.live_version is null) >= 3 then
    raise exception 'unpaid-limit';
  end if;
  if coalesce(array_length(pages, 1), 0) = 0 then return 0; end if;
  if array_length(pages, 1) > 20 then raise exception 'page-limit'; end if;
  h := lower(regexp_replace(substring(c.source_url from '^https?://([^/:?#]+)'), '^www\.', ''));
  home := trim(both '/' from coalesce(substring(c.source_url from '^https?://[^/?#]+(/[^?#]*)?'), ''));
  foreach u in array pages loop
    if length(u) > 2000 or u !~* '^https?://' or lower(regexp_replace(substring(u from '^https?://([^/:?#]+)'), '^www\.', '')) <> h then raise exception 'bad-page'; end if;
    p := coalesce(trim(both '/' from substring(u from '^https?://[^/?#]+(/[^?#]*)?')), '');
    if p = '' or p = home then continue; end if;
    if p !~ '^[a-z0-9-]+(/[a-z0-9-]+)*$' or split_part(p, '/', 1) in ('a', 'desktop', 'mobile', '_p', 'c') then raise exception 'bad-page'; end if;
    if exists (select 1 from copy_page where copy_id = cid and path = p) then continue; end if;
    n := n + 1;
    insert into copy_page (copy_id, page_id, path, source_url, sort, waiting)
      values (cid, new_page_id(cid), p, u, (select coalesce(max(sort), 0) + 1 from copy_page where copy_id = cid), true);
  end loop;
  if n = 0 then return 0; end if;
  if (select count(*) from copy_page where copy_id = cid and path <> '') > coalesce(s.page_limit, 0) then raise exception 'page-limit'; end if;
  update copy set page_count = 1 + (select count(*) from copy_page where copy_id = cid and path <> ''), updated_at = now(),
    pages_late_at = case when pages_late_at is null and accept_by is not null and accept_by - interval '3 days' < now() then now() else pages_late_at end
    where id = cid;
  update copy set accept_by = accept_by(cid) where id = cid and accept_by is distinct from accept_by(cid);   -- the three days, if just earned
  if not exists (select 1 from copy_job where copy_id = cid and kind = 'pages' and state = 'queued') then
    insert into copy_job (copy_id, attempt, url, kind) values (cid, 0, c.source_url, 'pages');
  end if;
  return n;
end $$;
revoke execute on function add_copy_pages(text, text[]) from public, anon;
grant execute on function add_copy_pages(text, text[]) to authenticated;

-- The deadline (schema-payments.sql), with two changes: a pages job's email doesn't restart the 14 days, and pages
-- added late add three days, once.
create or replace function accept_by(cid text, sent timestamptz default null) returns timestamptz
language sql stable security definer set search_path = public as $$
  select case when p.deadlines_from is null or p.accept_days is null or t.at is null then null
              else greatest(t.at, p.deadlines_from) + make_interval(days => p.accept_days) + case when t.late then interval '3 days' else interval '0' end end
  from payment_settings p,
       (select greatest(sent, c.ready_emailed_at,
                        (select max(j.emailed_at) from copy_job j where j.copy_id = c.id and j.kind = 'copy')) at,
               c.pages_late_at is not null as late
          from copy c where c.id = cid) t;
$$;
revoke execute on function accept_by(text, timestamptz) from public, anon, authenticated;

-- A refinement's email restarts the clock (schema-payments.sql); a pages job's never does.
create or replace function job_accept_by_set() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.kind = 'pages' then return null; end if;
  update copy set accept_by = accept_by(new.copy_id, new.emailed_at) where id = new.copy_id;
  return null;
end $$;

drop trigger if exists copy_pages_late on copy;
drop function if exists copy_pages_late_set();

-- Accept and checkout both ask this first (schema-payments.sql); while pages are being made, both wait.
create or replace function offer_open(cid text) returns boolean language plpgsql stable security definer set search_path = public as $$
begin
  if exists (select 1 from copy_page where copy_id = cid and waiting) then raise exception 'pages-being-made'; end if;
  return coalesce((select accept_by from copy where id = cid) > now(), true);
end $$;
revoke execute on function offer_open(text) from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'preserve_runner') then
    grant execute on function accept_by(text, timestamptz), offer_open(text) to preserve_runner;
  end if;
end $$;

-- Refinement (schema-inner-pages.sql) counts its rounds without pages jobs, and doesn't send pins on a page that
-- isn't made yet. Otherwise unchanged.
create or replace function refine_copy(cid text) returns int language plpgsql security definer set search_path = public as $$
declare c copy; pins jsonb; last_round timestamptz; rounds int;
begin
  select * into c from copy where id = cid and is_member(studio_id);
  if c.id is null then raise exception 'not-found'; end if;
  if c.status <> 'review' then raise exception 'not-in-review'; end if;
  if c.manual_review_at is not null then raise exception 'with-our-team'; end if;
  select count(*) - 1, max(queued_at) into rounds, last_round from copy_job where copy_id = cid and kind = 'copy';
  if rounds >= 20 then raise exception 'refine-cap'; end if;
  if not exists (select 1 from copy_pin p left join copy_page g on g.copy_id = p.copy_id and g.page_id = p.page_id
      where p.copy_id = cid and p.resolved_at is null and g.left_out_at is null and not coalesce(g.waiting, false) and (
        (p.kind = 'issue' and coalesce(p.meta->>'report', '') = '' and coalesce(p.meta->>'outcome', '') <> 'fixed'
          and (p.created_at > last_round or p.meta->>'round_result' in ('still-different', 'not-found')))
     or (p.kind = 'finding' and p.meta->>'verdict' = 'fix'))) then raise exception 'no-new-notes'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('block_id', p.block_id, 'x', p.x, 'y', p.y, 'layout', p.layout,
           'body', case when p.kind = 'finding' then p.body || coalesce(' — ' || nullif(p.meta->>'note', ''), '') else p.body end,
           'from', case when p.kind = 'finding' then 'quality-check:' || coalesce(p.meta->>'code', '') else 'person' end,
           'page', coalesce(g.path, ''), 'version', p.version, 'at', p.created_at) order by p.created_at), '[]')
    into pins from copy_pin p left join copy_page g on g.copy_id = p.copy_id and g.page_id = p.page_id
    where p.copy_id = cid and p.resolved_at is null and g.left_out_at is null and not coalesce(g.waiting, false) and (
        (p.kind = 'issue' and coalesce(p.meta->>'report', '') = '' and coalesce(p.meta->>'outcome', '') <> 'fixed')
     or (p.kind = 'finding' and p.meta->>'verdict' = 'fix'));
  insert into copy_job (copy_id, attempt, url, user_context) values (cid, rounds + 2, c.source_url, pins);
  if rounds + 1 >= 20 then update copy set flagged_at = now() where id = cid; end if;
  update copy set status = 'processing', updated_at = now() where id = cid;
  return rounds + 1;
end $$;
grant execute on function refine_copy(text) to authenticated;

-- Taking the next job (schema-guards.sql), now never one whose Preserve already has a job running. A pages job whose
-- runner keeps dying is given up like any other; its waiting pages are taken out again so Accept isn't held up.
create or replace function claim_copy_job(worker text, lease_seconds int default 120)
returns table (id uuid, copy_id text, attempt int, url text, user_context jsonb, tries int, version int, page_id text)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare lost record;
begin
  for lost in update copy_job j set state = 'failed', step = null, finished_at = now(), worker_id = null, lease_until = null,
      error = 'Something went wrong on our side while making this copy. We’ve logged it and will try again.',
      internal_error = coalesce(j.internal_error || ' | ', '') || 'runner stopped responding ' || j.tries || ' times'
    where j.state = 'working' and j.lease_until < now() and j.tries >= 3 returning j.copy_id, j.kind
  loop
    if lost.kind = 'pages' then delete from copy_page g where g.copy_id = lost.copy_id and g.waiting; end if;
    update copy c set status = case when exists (select 1 from copy_version v where v.copy_id = c.id) then 'review' else 'failed' end, updated_at = now()
    where c.id = lost.copy_id and (lost.kind = 'copy' or c.status = 'review');
  end loop;

  return query
  update copy_job j set state = 'working', step = 'check-url', worker_id = worker, lease_until = now() + make_interval(secs => lease_seconds),
    started_at = now(), tries = j.tries + 1
  where j.id = (
    select t.id from copy_job t
    where (t.state = 'queued' or (t.state = 'working' and t.lease_until < now()))
      and (select count(*) from copy_job w where w.state = 'working' and w.lease_until >= now() and w.source_host = t.source_host) < 3
      and not exists (select 1 from copy_job o where o.copy_id = t.copy_id and o.id <> t.id and o.state = 'working' and o.lease_until >= now())
    order by t.priority desc,
      (select count(*) from copy_job w join copy wc on wc.id = w.copy_id
        where w.state = 'working' and w.lease_until >= now()
          and wc.studio_id = (select tc.studio_id from copy tc where tc.id = t.copy_id)),
      t.queued_at
    for update of t skip locked limit 1)
  returning j.id, j.copy_id, j.attempt, j.url, j.user_context, j.tries, j.version,
    (select p.page_id from copy_page p where p.copy_id = j.copy_id and p.path = '');
end $$;
revoke execute on function claim_copy_job(text, int) from public, anon, authenticated;
