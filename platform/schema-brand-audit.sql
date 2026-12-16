-- Read a studio's colors, fonts and button shape from its own site (brand settings, piece 3; plan
-- https://claude.ai/artifact/Na7LWmrXoNZk12PNcMd5e7). The owner pastes an address in Account settings → Brand; the
-- runner opens it once in its browser (harness/brand-audit.mjs: about five seconds, no AI) and writes back what it
-- found and a best guess for each slot. Nothing is changed on the studio's brand: the owner picks, then saves as before
-- (set_studio_brand). One row per studio, the latest ask; asking again replaces it.
-- Safe to run more than once. Undo: drop table brand_audit; drop function request_brand_audit, claim_brand_audit.

create table if not exists brand_audit (
  studio_id     uuid primary key references studio (id) on delete cascade,
  url           text not null check (length(url) <= 500),
  state         text not null default 'queued' check (state in ('queued', 'working', 'done', 'failed')),
  requested_by  uuid references person (id) on delete set null,
  requested_at  timestamptz not null default now(),
  finished_at   timestamptz,
  worker_id     text,
  lease_until   timestamptz,
  tries         int not null default 0,
  result        jsonb,               -- colors, fonts, shape, icons, guess (brand-audit.mjs)
  error         text,                -- shown to the owner
  day           date not null default current_date,
  asks_today    int not null default 0  -- a studio may ask 30 times a day: each ask opens a site in our browser
);
alter table brand_audit enable row level security;
drop policy if exists brand_audit_read on brand_audit;
create policy brand_audit_read on brand_audit for select using (is_member(studio_id));
revoke insert, update, delete on brand_audit from anon, authenticated;

-- Ask. Only a web address on the public internet: no other schemes, no bare machine names or private addresses (the
-- runner's browser would open them). A second ask while one is under way is turned down.
create or replace function request_brand_audit(site text) returns void language plpgsql security definer set search_path = public as $$
declare s uuid := my_studio(); u text := btrim(coalesce(site, '')); host text; b brand_audit;
begin
  if s is null then raise exception 'not-found'; end if;
  if u !~* '^https?://' then u := 'https://' || u; end if;
  host := lower(substring(u from '^https?://([^/:?#]+)'));
  if length(u) > 500 or host is null or host !~ '^[a-z0-9.-]+\.[a-z]{2,}$' or host ~ '(^|\.)(localhost|local|internal|lan)$'
     or host ~ '^[0-9.]+$' then raise exception 'bad-url'; end if;
  select * into b from brand_audit where studio_id = s;
  if b.state in ('queued', 'working') and b.requested_at > now() - interval '3 minutes' then raise exception 'busy'; end if;
  if b.day = current_date and b.asks_today >= 30 then raise exception 'too-many'; end if;
  insert into brand_audit (studio_id, url, state, requested_by, requested_at, finished_at, worker_id, lease_until, tries, result, error, day, asks_today)
  values (s, u, 'queued', auth.uid(), now(), null, null, null, 0, null, null, current_date, 1)
  on conflict (studio_id) do update set url = excluded.url, state = 'queued', requested_by = excluded.requested_by, requested_at = now(),
    finished_at = null, worker_id = null, lease_until = null, tries = 0, result = null, error = null,
    asks_today = case when brand_audit.day = current_date then brand_audit.asks_today + 1 else 1 end, day = current_date;
end $$;
revoke execute on function request_brand_audit(text) from public, anon;
grant execute on function request_brand_audit(text) to authenticated;

-- The runner takes the next ask, with a short lease; one whose runner died twice fails.
create or replace function claim_brand_audit(worker text, lease_seconds int default 120)
returns table (studio_id uuid, url text, tries int)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
begin
  update brand_audit a set state = 'failed', finished_at = now(), worker_id = null, lease_until = null,
    error = 'We couldn’t read that site. Try again, or pick your colors by hand.'
  where a.state = 'working' and a.lease_until < now() and a.tries >= 2;
  return query
  update brand_audit a set state = 'working', worker_id = worker, lease_until = now() + make_interval(secs => lease_seconds), tries = a.tries + 1
  where a.studio_id = (select t.studio_id from brand_audit t where t.state = 'queued' or (t.state = 'working' and t.lease_until < now())
                       order by t.requested_at for update skip locked limit 1)
  returning a.studio_id, a.url, a.tries;
end $$;
revoke execute on function claim_brand_audit(text, int) from public, anon, authenticated;

-- Wake the runner at once (schema-wake.sql), as a queued copy does.
-- Skipped where schema-wake.sql isn't applied (a test database).
drop trigger if exists wake_on_brand_audit on brand_audit;
do $$ begin
  if to_regprocedure('wake_runner()') is not null then
    create trigger wake_on_brand_audit after insert or update of state on brand_audit for each row when (new.state = 'queued') execute function wake_runner();
  end if;
end $$;
