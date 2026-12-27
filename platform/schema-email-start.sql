-- Starting a Preserve with just an email (Jeremy, 2026-12-22): the address, then "Where should we send your Preserve?",
-- and the build starts at once, with no account step. The "Preserve is ready" email's link signs them in, which is when
-- the account appears (the same way as claiming a Preserve made for someone). Safe to run again.
--
-- How it fits together:
-- - An email with no account gets a guest studio: a studio with no members whose pending_email is that address. Its
--   Preserves wait there. The first sign-in with that address (the ready email's link, or Google) makes the person
--   the guest studio's owner instead of a new studio (handle_new_user below).
-- - An email that already has an account starts the Preserve straight in that account's studio.
-- - email_start keeps one row per Preserve started this way: the waiting page's token, and what the caps count.
-- - The host (platform/host) is the only caller of start_by_email, after its bot check. The waiting page reads
--   start_status and may correct the address once or twice with change_start_email; both go by the token alone.
-- - The ready email goes to every new Preserve's owner once, when it first reaches review (ready_email_outbox), only
--   for Preserves made after email_settings.ready_emails_from, so turning it on never emails about old Preserves.

alter table studio add column if not exists pending_email text;
create unique index if not exists studio_pending_email on studio (pending_email) where pending_email is not null;
alter table copy add column if not exists ready_emailed_at timestamptz;

-- One row of switches and caps. paused stops every start by email at once (the pause switch Jeremy approved in
-- October); ready_emails_from null keeps the ready email off.
create table if not exists email_settings (
  only_row boolean primary key default true check (only_row),
  paused boolean not null default false,
  per_email_day int not null default 3,    -- starts for one address in 24 hours
  per_ip_day int not null default 3,       -- starts from one network address in 24 hours
  per_site_day int not null default 5,     -- starts of one site in 24 hours, whoever asks
  per_day int not null default 100,        -- starts by email in all, in 24 hours
  ready_emails_from timestamptz
);
insert into email_settings (only_row) values (true) on conflict do nothing;
alter table email_settings enable row level security;
revoke all on email_settings from anon, authenticated;

create table if not exists email_start (
  token text primary key,
  copy_id text not null references copy(id) on delete cascade,
  email text not null,
  ip_hash text,
  site_host text,
  changes int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists email_start_email on email_start (email, created_at);
create index if not exists email_start_ip on email_start (ip_hash, created_at);
create index if not exists email_start_site on email_start (site_host, created_at);
create index if not exists email_start_copy on email_start (copy_id);
alter table email_start enable row level security;
revoke all on email_start from anon, authenticated;

-- A studio's address, from an email: the part before the @, made safe, unique.
create or replace function new_studio_slug(email text) returns text language plpgsql security definer set search_path = public as $$
declare
  base text := coalesce(nullif(regexp_replace(lower(split_part(email, '@', 1)), '[^a-z0-9]+', '-', 'g'), ''), 'studio');
  s text;
begin
  base := trim(both '-' from left(base, 30));
  if length(base) < 2 then base := 'studio'; end if;
  s := base;
  while exists (select 1 from studio where studio.slug = s) loop s := base || '-' || substr(md5(random()::text), 1, 4); end loop;
  return s;
end $$;

-- New sign-in: make the person and their membership. Their studio is the guest studio waiting for their address, if
-- there is one (a Preserve started with just this email), and otherwise a new studio named after them.
create or replace function handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
declare
  sid uuid;
  nm text := coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', split_part(new.email, '@', 1));
begin
  insert into person (id, email, name) values (new.id, new.email, nm);
  select id into sid from studio where pending_email = lower(new.email)
    and not exists (select 1 from studio_member m where m.studio_id = studio.id) for update;
  if sid is not null then
    update studio set pending_email = null, name = nm || '''s studio' where id = sid;
    update copy set created_by = new.id where studio_id = sid and created_by is null;
  else
    insert into studio (slug, name) values (new_studio_slug(new.email), nm || '''s studio') returning id into sid;
  end if;
  insert into studio_member (studio_id, person_id, role) values (sid, new.id, 'owner');
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function handle_new_user();

-- The body of request_copy (schema-guards.sql), for a given studio, so a start by email makes a Preserve exactly the
-- way the app does. request_copy and request_copy_pages below are the signed-in doors to these.
create or replace function request_copy_in(s uuid, by_person uuid, page_url text) returns text language plpgsql security definer set search_path = public as $$
declare
  cid text;
  base text;
  nm text;
  n int := 1;
begin
  if s is null then raise exception 'not-signed-in'; end if;
  if length(page_url) > 2000
     or page_url !~* '^https?://([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z][a-z0-9-]*[a-z0-9]([/?#]|$)'
     or page_url ~ '\s'
     or page_url ~* '^https?://([^/?#]*\.)?(localhost|local|internal|lan|home|corp|test|invalid|example)([/?#]|$)' then
    raise exception 'bad-url';
  end if;
  -- One at a time per studio, so two submissions at once can't both take the day's last one.
  perform 1 from studio where id = s for update;
  perform check_limit(s);
  if studio_made_today(s) >= (select daily_limit from studio where id = s) then
    raise exception 'daily-limit' using hint = 'This studio has reached its limit of new Preserves for 24 hours.';
  end if;
  base := left(trim(both '-' from regexp_replace(lower(regexp_replace(substring(page_url from '^https?://([^/:]+)'), '^www\.', '')), '[^a-z0-9]+', '-', 'g')), 50);
  base := coalesce(nullif(split_part(base, '-', 1), ''), 'copy');
  nm := base;
  while exists (select 1 from copy_name where studio_id = s and name = nm) loop n := n + 1; nm := base || '-' || n; end loop;
  insert into copy (studio_id, source_url, created_by) values (s, page_url, by_person) returning id into cid;
  insert into copy_name (studio_id, name, copy_id) values (s, nm, cid);
  insert into copy_job (copy_id, attempt, url) values (cid, 1, page_url);
  return cid;
end $$;

create or replace function request_copy(page_url text) returns text language plpgsql security definer set search_path = public as $$
begin
  return request_copy_in(my_studio(), auth.uid(), page_url);
end $$;

-- The body of request_copy_pages (schema-inner-pages.sql), for a given studio.
create or replace function request_copy_pages_in(s uuid, by_person uuid, page_url text, pages text[]) returns text language plpgsql security definer set search_path = public as $$
declare cid text; lim int; u text; p text; h text; n int := 0;
begin
  select page_limit into lim from studio where id = s;
  if coalesce(array_length(pages, 1), 0) > 20 then raise exception 'page-limit'; end if;
  cid := request_copy_in(s, by_person, page_url);
  h := lower(regexp_replace(substring(page_url from '^https?://([^/:?#]+)'), '^www\.', ''));
  foreach u in array coalesce(pages, '{}') loop
    if length(u) > 2000 or u !~* '^https?://' or lower(regexp_replace(substring(u from '^https?://([^/:?#]+)'), '^www\.', '')) <> h then raise exception 'bad-page'; end if;
    p := trim(both '/' from substring(u from '^https?://[^/?#]+(/[^?#]*)?'));
    p := coalesce(p, '');
    if p = '' or p = trim(both '/' from coalesce(substring(page_url from '^https?://[^/?#]+(/[^?#]*)?'), '')) then continue; end if;
    if p !~ '^[a-z0-9-]+(/[a-z0-9-]+)*$' or split_part(p, '/', 1) in ('a', 'desktop', 'mobile', '_p', 'c') then raise exception 'bad-page'; end if;
    if exists (select 1 from copy_page where copy_id = cid and path = p) then continue; end if;
    n := n + 1;
    insert into copy_page (copy_id, page_id, path, source_url, sort) values (cid, new_page_id(cid), p, u, n);
  end loop;
  if n > coalesce(lim, 0) then raise exception 'page-limit'; end if;
  update copy set page_count = 1 + n where id = cid;
  return cid;
end $$;

create or replace function request_copy_pages(page_url text, pages text[]) returns text language plpgsql security definer set search_path = public as $$
begin
  return request_copy_pages_in(my_studio(), auth.uid(), page_url, pages);
end $$;

-- Where a Preserve for this address goes: the studio of the account with this email, or its guest studio (made if
-- needed). The person, when there is one.
create or replace function studio_for_email(e text, make boolean, out sid uuid, out pid uuid) language plpgsql security definer set search_path = public as $$
begin
  select m.studio_id, p.id into sid, pid from person p join studio_member m on m.person_id = p.id
    where lower(p.email) = e order by m.created_at limit 1;
  if sid is not null then return; end if;
  select id into sid from studio where pending_email = e;
  if sid is null and make then
    insert into studio (slug, name, pending_email) values (new_studio_slug(e), split_part(e, '@', 1) || '''s studio', e) returning id into sid;
  end if;
end $$;

create or replace function clean_email(em text) returns text language plpgsql immutable as $$
declare e text := lower(trim(coalesce(em, '')));
begin
  if length(e) > 254 or e !~ '^[a-z0-9.!#$%&''*+/=?^_`{|}~-]+@([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z][a-z0-9-]*[a-z0-9]$'
     or e ~ '@([^@]*\.)?(localhost|local|internal|lan|home|corp|test|invalid|example)$' then
    raise exception 'bad-email';
  end if;
  return e;
end $$;

-- Start a Preserve for an email. Called by the host only, after its bot check; ip_key is a hash of the network
-- address, never the address itself. Answers { token, copy }: the token opens the waiting page.
create or replace function start_by_email(em text, page_url text, pages text[], ip_key text) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  e text := clean_email(em);
  lim email_settings;
  site text := lower(regexp_replace(substring(page_url from '^https?://([^/:?#]+)'), '^www\.', ''));
  st record;
  cid text;
  tok text := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
begin
  -- One start at a time, so two at once can't both take the last place under a cap.
  select * into lim from email_settings for update;
  if lim.paused then raise exception 'starts-paused'; end if;
  if (select count(*) from email_start where created_at > now() - interval '24 hours') >= lim.per_day then raise exception 'busy-today'; end if;
  if (select count(*) from email_start where email = e and created_at > now() - interval '24 hours') >= lim.per_email_day then raise exception 'email-limit'; end if;
  if exists (select 1 from email_start s join copy c on c.id = s.copy_id where s.email = e and c.status = 'processing') then raise exception 'email-busy'; end if;
  if ip_key is not null and (select count(*) from email_start s where s.ip_hash = ip_key and created_at > now() - interval '24 hours') >= lim.per_ip_day then raise exception 'ip-limit'; end if;
  if (select count(*) from email_start where site_host = site and created_at > now() - interval '24 hours') >= lim.per_site_day then raise exception 'site-limit'; end if;
  select * into st from studio_for_email(e, true);
  cid := request_copy_pages_in(st.sid, st.pid, page_url, coalesce(pages, '{}'));
  insert into email_start (token, copy_id, email, ip_hash, site_host) values (tok, cid, e, ip_key, site);
  return jsonb_build_object('token', tok, 'copy', cid);
end $$;

-- What the waiting page shows, by its token: the Preserve's progress (the same fields the dashboard's time-to-finish
-- uses), the address we'll email, and whether the email has gone. Nothing else about the studio or account.
create or replace function start_status(tok text) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r email_start; c copy; j copy_job;
begin
  select * into r from email_start where token = tok;
  if r.token is null then raise exception 'not-found'; end if;
  select * into c from copy where id = r.copy_id;
  select * into j from copy_job where copy_id = c.id order by attempt desc limit 1;
  return jsonb_build_object(
    'id', c.id, 'url', c.source_url, 'title', c.title, 'status', c.status, 'created', c.created_at,
    'pages', coalesce(c.page_count, 1), 'email', r.email, 'emailed', c.ready_emailed_at is not null,
    'changeable', c.ready_emailed_at is null and r.changes < 3,
    'job', jsonb_build_object('attempt', j.attempt, 'state', j.state, 'step', j.step, 'startedAt', j.started_at, 'tries', j.tries,
      'code', j.verdict -> 'reasons' -> 0 ->> 'code'),
    'queue', case when j.state = 'queued' then jsonb_build_object(
      'ahead', (select count(*) from copy_job t where t.state = 'queued' and t.id <> j.id
                 and (t.priority > j.priority or (t.priority = j.priority and t.queued_at < j.queued_at))),
      'working', (select count(*) from copy_job w where w.state = 'working' and w.lease_until >= now()),
      'slots', 2) else null end);
end $$;

-- Move a Preserve to another studio, with a name that's free there.
create or replace function move_copy_to(cid text, to_studio uuid) returns void language plpgsql security definer set search_path = public as $$
declare base text; nm text; n int := 1; from_studio uuid;
begin
  select studio_id into from_studio from copy where id = cid for update;
  if from_studio = to_studio then return; end if;
  select name into base from copy_name where copy_id = cid order by is_current desc, created_at desc limit 1;
  base := coalesce(base, 'copy');
  delete from copy_name where copy_id = cid;
  nm := base;
  while exists (select 1 from copy_name where studio_id = to_studio and name = nm) loop n := n + 1; nm := base || '-' || n; end loop;
  update copy set studio_id = to_studio, updated_at = now() where id = cid;
  insert into copy_name (studio_id, name, copy_id) values (to_studio, nm, cid);
  -- A guest studio left with nothing in it goes.
  delete from studio s where s.id = from_studio and s.pending_email is not null
    and not exists (select 1 from copy where studio_id = s.id) and not exists (select 1 from studio_member where studio_id = s.id);
end $$;

-- "Wrong address? Change it" on the waiting page: before the ready email goes, a few times at most.
create or replace function change_start_email(tok text, em text) returns void language plpgsql security definer set search_path = public as $$
declare r email_start; e text := clean_email(em); c copy; st record; lim email_settings;
begin
  select * into lim from email_settings;
  select * into r from email_start where token = tok for update;
  if r.token is null then raise exception 'not-found'; end if;
  select * into c from copy where id = r.copy_id;
  if c.ready_emailed_at is not null then raise exception 'already-sent'; end if;
  if r.changes >= 3 then raise exception 'too-many'; end if;
  if e = r.email then return; end if;
  if (select count(*) from email_start where email = e and created_at > now() - interval '24 hours') >= lim.per_email_day then raise exception 'email-limit'; end if;
  select * into st from studio_for_email(e, true);
  perform move_copy_to(c.id, st.sid);
  update copy set created_by = st.pid where id = c.id;
  update email_start set email = e, changes = changes + 1 where token = tok;
end $$;

-- Ready emails to send: a new Preserve that has reached review for the first time, not with our team, made after the
-- ready email was turned on. email is the owner's, or the guest studio's address (needs_account: make the account
-- first, so the link can sign them in).
-- (schema-ready-batch.sql replaces it, with other columns: dropped first so this file can run again.)
drop function if exists ready_email_outbox();
create or replace function ready_email_outbox() returns table (copy_id text, email text, person_name text, title text, url text, pages int, needs_account boolean)
language sql stable security definer set search_path = public as $$
  select c.id, coalesce(p.email, s.pending_email), p.name, c.title, c.source_url, coalesce(c.page_count, 1), p.id is null
  from copy c join studio s on s.id = c.studio_id
  cross join email_settings es
  left join lateral (select pp.id, pp.email, pp.name from studio_member m join person pp on pp.id = m.person_id
                     where m.studio_id = s.id order by (m.role = 'owner') desc, m.created_at limit 1) p on true
  where es.ready_emails_from is not null and c.created_at >= es.ready_emails_from
    and c.status = 'review' and c.ready_emailed_at is null and c.manual_review_at is null
    and coalesce(p.email, s.pending_email) is not null
    and coalesce(p.email, s.pending_email) !~* '@([^@]*\.)?example\.(com|org|net)$'  -- test accounts
  order by c.created_at limit 20;
$$;

create or replace function mark_ready_emailed(cid text) returns void language sql security definer set search_path = public as $$
  update copy set ready_emailed_at = now() where id = cid and ready_emailed_at is null;
$$;

-- The ready email's link, when clicked: who to sign in, and the Preserve to open.
create or replace function ready_link_target(cid text) returns table (email text, needs_account boolean, status text)
language sql stable security definer set search_path = public as $$
  select coalesce(p.email, s.pending_email), p.id is null, c.status
  from copy c join studio s on s.id = c.studio_id
  left join lateral (select pp.id, pp.email from studio_member m join person pp on pp.id = m.person_id
                     where m.studio_id = s.id order by (m.role = 'owner') desc, m.created_at limit 1) p on true
  where c.id = cid;
$$;

revoke execute on function new_studio_slug(text), request_copy_in(uuid, uuid, text), request_copy_pages_in(uuid, uuid, text, text[]),
  studio_for_email(text, boolean), start_by_email(text, text, text[], text), move_copy_to(text, uuid),
  ready_email_outbox(), mark_ready_emailed(text), ready_link_target(text) from public, anon, authenticated;
grant execute on function start_by_email(text, text, text[], text), ready_email_outbox(), mark_ready_emailed(text), ready_link_target(text), start_status(text) to preserve_runner;
-- The waiting page has no sign-in: the token is its key.
grant execute on function start_status(text), change_start_email(text, text) to anon, authenticated;
grant execute on function request_copy(text), request_copy_pages(text, text[]) to authenticated;
grant select, update on email_settings to preserve_runner;
