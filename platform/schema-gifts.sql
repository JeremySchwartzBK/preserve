-- Gifts to the Team (Jeremy, 2026-12-12 and 2026-12-26; design: https://claude.ai/artifact/TBomFvtPM3kbd2vHohNRcQ).
-- The owner of an accepted Preserve gives each person in its Team (credit pins that aren't Tools) a copy of their own,
-- free. Each person gets one claim link, good for six months. The link opens a public claim page that shows the
-- Preserve; "Claim it" signs them in (or makes their account), and the copy lands Live in their own studio.
--
--   - A claimed copy is a Preserve of its own: new id, its own name and link, its own copy of the files, the giver's Tour
--     and Team copied over (the giver chooses). It arrives accepted (paid_with 'claim'): the capture was accepted by
--     the giver and can't change. It costs neither side anything and never touches a Preserve balance.
--   - Files are copied by the runner (copy_clone below, runner.mjs cloneCopies): until they are, the copy has no
--     version, so the serving sync leaves it alone and the Dashboard shows it as being made.
--   - Deleting the giver's Preserve takes its unclaimed gifts with it; copies already claimed stay.
--   - Funnel steps (schema-tracking.sql's log_event, when it's there): gift_sent and gift_claimed.
--
-- Made-for-you claims (kind 'outreach'; Jeremy, 2026-12-27, first test: three Circle partners). We make a Preserve of a
-- designer's site in one of our own studios and accept it, then make_outreach_gift (team only, run from SQL) gives one
-- claim link for 14 days (Jeremy, 2026-12-21: outreach offers last 14 days; storage stays six months). The claim page
-- says "<name>, we preserved <title> for you." Their copy carries no Tour or Team and lands in review in their studio,
-- where Accept is free (approve_copy below); after that it is like any accepted Preserve.
-- Undo: drop function team_gifts, make_gift, withdraw_gift, gift_preview, claim_gift, clones_due, finish_clone,
--   fail_clone; drop table copy_clone, gift cascade; alter table copy drop column gift_id, drop column cloned_from, drop column fonts_studio_id.
-- Safe to run again.

create table if not exists gift (
  id               uuid primary key default gen_random_uuid(),
  token            text not null unique default replace(gen_random_uuid()::text, '-', ''),
  source_copy_id   text not null references copy (id) on delete cascade,
  credit_pin_id    uuid references copy_pin (id) on delete set null,   -- the Team member it's for
  person_name      text not null,                                     -- their name when the gift was made
  email            text,                                              -- for our own email, later (not used yet)
  carry_tour       boolean not null default true,
  carry_team       boolean not null default true,
  created_by       uuid references person (id) on delete set null,
  created_at       timestamptz not null default now(),
  expires_at       timestamptz not null default now() + interval '6 months',  -- Jeremy, 2026-12-21: revisit 5 months after launch
  withdrawn_at     timestamptz,
  claimed_at       timestamptz,
  claimed_by       uuid references person (id) on delete set null,
  claimed_copy_id  text references copy (id) on delete set null
);
alter table gift add column if not exists kind text not null default 'team';
alter table gift drop constraint if exists gift_kind_ok;
alter table gift add constraint gift_kind_ok check (kind in ('team', 'outreach'));
-- One open gift per Team member (Jeremy, 2026-12-12: one link per person).
create unique index if not exists gift_one_per_person on gift (source_copy_id, credit_pin_id) where withdrawn_at is null;
-- One open made-for-you link per Preserve.
create unique index if not exists gift_one_outreach on gift (source_copy_id) where kind = 'outreach' and withdrawn_at is null;
alter table gift enable row level security;
revoke all on gift from anon, authenticated;

alter table copy add column if not exists gift_id uuid references gift (id) on delete set null;
alter table copy add column if not exists cloned_from text;   -- the Preserve a claimed copy was made from (lineage, takedowns)
-- A gift to a Team member keeps the giver's font choices: their "I have the rights", their uploaded fonts and their
-- Adobe Fonts connection serve the gifted copy too, and the collaborator is never asked about fonts (Jeremy,
-- 2026-12-30). Serving (runner.mjs syncServing) reads fonts from this studio when it is set. Not for made-for-you
-- copies: those designers confirm fonts in review as usual (Jeremy, 2026-11-23).
alter table copy add column if not exists fonts_studio_id uuid references studio (id) on delete set null;
-- Also made by schema-payments.sql; here too so the two files work in either order. Keep the two lists the same.
alter table copy add column if not exists accepted_at timestamptz;
alter table copy add column if not exists paid_with text;
alter table copy drop constraint if exists copy_paid_with_ok;
alter table copy add constraint copy_paid_with_ok check (paid_with in ('card', 'balance', 'gift', 'unlimited', 'free', 'claim'));

-- Files still to copy for a claimed Preserve. The version row is kept here so the copy can be finished even if the
-- giver deletes theirs meanwhile (the files would be gone then, and the copy fails instead).
create table if not exists copy_clone (
  copy_id      text primary key references copy (id) on delete cascade,
  src          text not null,
  version      int not null,
  version_row  jsonb not null,
  queued_at    timestamptz not null default now(),
  tries        int not null default 0,
  done_at      timestamptz,
  error        text
);
alter table copy_clone add column if not exists to_review boolean not null default false;   -- made-for-you claims
alter table copy_clone enable row level security;
revoke all on copy_clone from anon, authenticated;

-- Funnel steps, when schema-tracking.sql is loaded; nothing otherwise.
create or replace function gift_event(step text, s uuid, cid text, detail jsonb) returns void language plpgsql security definer set search_path = public as $$
begin
  if to_regprocedure('log_event(text, uuid, text, jsonb)') is null then return; end if;
  execute 'select log_event($1, $2, $3, $4)' using step, s, cid, detail;
exception when others then null;  -- a funnel record never stops a gift
end $$;
revoke execute on function gift_event(text, uuid, text, jsonb) from public, anon, authenticated;

create or replace function gift_state(g gift) returns text language sql stable as $$
  select case when g.claimed_at is not null then 'claimed' when g.withdrawn_at is not null then 'withdrawn'
    when g.expires_at < now() then 'expired' else 'open' end;
$$;

-- An accepted Preserve the signed-in person may give from.
create or replace function giftable(cid text) returns copy language plpgsql stable security definer set search_path = public as $$
declare c copy;
begin
  select * into c from copy where id = cid and is_member(studio_id);
  if c.id is null then raise exception 'not-found'; end if;
  if c.live_version is null or c.status not in ('ready', 'paused', 'archived') or c.paid_with = 'claim' then raise exception 'not-giftable'; end if;
  return c;
end $$;
revoke execute on function giftable(text) from public, anon, authenticated;

-- The Team tab's list: each person in the Team, with their gift if one was made.
create or replace function team_gifts(cid text) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare c copy := giftable(cid);
begin
  return coalesce((select jsonb_agg(jsonb_build_object('pin', p.id, 'name', p.body, 'role', coalesce(p.meta->>'role', ''),
      'gift', (select jsonb_build_object('id', g.id, 'token', g.token, 'state', gift_state(g), 'expires_at', g.expires_at,
          'claimed_at', g.claimed_at, 'carry_tour', g.carry_tour, 'carry_team', g.carry_team)
        from gift g where g.source_copy_id = c.id and g.credit_pin_id = p.id and g.withdrawn_at is null))
      order by p.sort, p.created_at)
    from copy_pin p where p.copy_id = c.id and p.kind = 'credit' and p.resolved_at is null
      and coalesce(p.meta->>'type', '') not in ('tool', 'cta')), '[]');
end $$;
grant execute on function team_gifts(text) to authenticated;

-- Make (or return) the gift for one Team member. A gift not yet claimed takes the latest Tour and Team choices.
create or replace function make_gift(cid text, pin uuid, tour boolean default true, team boolean default true) returns jsonb language plpgsql security definer set search_path = public as $$
declare c copy := giftable(cid); p copy_pin; g gift;
begin
  select * into p from copy_pin where id = pin and copy_id = c.id and kind = 'credit' and resolved_at is null
    and coalesce(meta->>'type', '') not in ('tool', 'cta');
  if p.id is null then raise exception 'not-team'; end if;
  select * into g from gift where source_copy_id = c.id and credit_pin_id = pin and withdrawn_at is null for update;
  if g.id is not null and gift_state(g) = 'expired' then
    update gift set withdrawn_at = now() where id = g.id;
    g := null;
  end if;
  if g.id is null then
    insert into gift (source_copy_id, credit_pin_id, person_name, carry_tour, carry_team, created_by)
      values (c.id, pin, p.body, tour, team, auth.uid()) returning * into g;
    perform gift_event('gift_sent', c.studio_id, c.id, jsonb_build_object('gift', g.id));
  elsif g.claimed_at is null then
    update gift set carry_tour = tour, carry_team = team, person_name = p.body where id = g.id returning * into g;
  end if;
  return jsonb_build_object('id', g.id, 'token', g.token, 'state', gift_state(g), 'expires_at', g.expires_at);
end $$;
grant execute on function make_gift(text, uuid, boolean, boolean) to authenticated;

-- Take back a gift nobody has claimed: its link stops working. A new one can be made for the same person.
create or replace function withdraw_gift(gid uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  update gift g set withdrawn_at = now() where g.id = gid and g.claimed_at is null and g.withdrawn_at is null
    and exists (select 1 from copy c where c.id = g.source_copy_id and is_member(c.studio_id));
  if not found then raise exception 'not-found'; end if;
end $$;
grant execute on function withdraw_gift(uuid) to authenticated;

-- The claim page, for anyone holding the link: who it's from, what it is, and a link to see it.
create or replace function gift_preview(tok text) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare g gift; c copy; s studio; nm text;
begin
  select * into g from gift where token = tok;
  if g.id is null or g.withdrawn_at is not null then raise exception 'not-found'; end if;
  select * into c from copy where id = g.source_copy_id;
  select * into s from studio where id = c.studio_id;
  select name into nm from copy_name where copy_id = c.id and is_current;
  return jsonb_build_object('kind', g.kind, 'state', gift_state(g), 'for', g.person_name, 'from', s.name, 'title', c.title,
    'site', c.source_url, 'pages', (select count(*) from copy_page where copy_id = c.id and left_out_at is null),
    'expires_at', g.expires_at,
    -- The giver's link while it is Live; their own copy once claimed (only to the person who claimed it).
    'view', case when c.status = 'ready' and nm is not null then 'https://view.preserve.studio/' || s.slug || '/' || nm end,
    'mine', g.claimed_by is not null and g.claimed_by = auth.uid(),
    'copy', case when g.claimed_by = auth.uid() then g.claimed_copy_id end);
end $$;
grant execute on function gift_preview(text) to anon, authenticated;

-- Claim: the copy is made in the signed-in person's studio. Claiming again (a second click, a reload) returns it.
create or replace function claim_gift(tok text) returns text language plpgsql security definer set search_path = public as $$
declare g gift; c copy; s uuid := my_studio(); cid text; base text; nm text; n int := 1;
begin
  if s is null then raise exception 'not-signed-in'; end if;
  select * into g from gift where token = tok for update;
  if g.id is null or g.withdrawn_at is not null then raise exception 'not-found'; end if;
  if g.claimed_at is not null then
    if g.claimed_by = auth.uid() and g.claimed_copy_id is not null then return g.claimed_copy_id; end if;
    raise exception 'already-claimed';
  end if;
  if g.expires_at < now() then raise exception 'expired'; end if;
  select * into c from copy where id = g.source_copy_id;
  if c.studio_id = s then raise exception 'own-gift' using hint = 'This gift is from your own studio. Send the link to the person it is for.'; end if;
  if c.live_version is null then raise exception 'not-found'; end if;

  cid := new_copy_id();
  insert into copy (id, studio_id, source_url, title, status, created_by, page_count, next_version, tour_start,
      ready_emailed_at, accepted_at, paid_with, gift_id, cloned_from, fonts_studio_id)
    values (cid, s, c.source_url, c.title, 'processing', auth.uid(), c.page_count, c.next_version,
      case when g.carry_tour then c.tour_start end, now(),
      case when g.kind = 'team' then now() end,   -- a made-for-you copy is accepted by its new owner, in review
      'claim', g.id, c.id, case when g.kind = 'team' then coalesce(c.fonts_studio_id, c.studio_id) end);
  -- The same pages under the same ids (the files are kept under them); the entry page the insert trigger made goes.
  delete from copy_page where copy_id = cid;
  insert into copy_page select (jsonb_populate_record(null::copy_page, to_jsonb(p) || jsonb_build_object('copy_id', cid))).*
    from copy_page p where p.copy_id = c.id;
  insert into copy_font select (jsonb_populate_record(null::copy_font, to_jsonb(f) || jsonb_build_object('copy_id', cid))).*
    from copy_font f where f.copy_id = c.id;
  insert into copy_pin select (jsonb_populate_record(null::copy_pin, to_jsonb(p)
      || jsonb_build_object('id', gen_random_uuid(), 'copy_id', cid, 'created_by', auth.uid(), 'created_at', now()))).*
    from copy_pin p where p.copy_id = c.id and p.resolved_at is null
      and ((p.kind = 'tour' and g.carry_tour) or (p.kind = 'credit' and (g.carry_team or coalesce(p.meta->>'type', '') = 'cta')));
  select name into base from copy_name where copy_id = c.id and is_current;
  base := coalesce(base, 'preserve'); nm := base;
  while exists (select 1 from copy_name where studio_id = s and name = nm) loop n := n + 1; nm := base || '-' || n; end loop;
  insert into copy_name (studio_id, name, copy_id) values (s, nm, cid);
  insert into copy_clone (copy_id, src, version, version_row, to_review)
    select cid, c.id, v.version, to_jsonb(v), g.kind = 'outreach' from copy_version v where v.copy_id = c.id and v.version = c.live_version;
  update gift set claimed_at = now(), claimed_by = auth.uid(), claimed_copy_id = cid where id = g.id;
  insert into serving_outbox (copy_id) values (cid) on conflict (copy_id) do nothing;  -- wakes the runner
  perform gift_event('gift_claimed', s, cid, jsonb_build_object('from', c.studio_id));
  return cid;
end $$;
grant execute on function claim_gift(text) to authenticated;

-- The runner's side (runner.mjs cloneCopies): what to copy, then finish or fail.
create or replace function clones_due() returns table (copy_id text, src text, version int, tries int) language sql security definer set search_path = public as $$
  update copy_clone k set tries = k.tries + 1 where k.copy_id in (
    select q.copy_id from copy_clone q where q.done_at is null and q.error is null order by q.queued_at limit 3 for update skip locked)
  returning k.copy_id, k.src, k.version, k.tries;
$$;

create or replace function finish_clone(cid text) returns void language plpgsql security definer set search_path = public as $$
declare k copy_clone;
begin
  select * into k from copy_clone where copy_id = cid and done_at is null for update;
  if k.copy_id is null then return; end if;
  insert into copy_version select (jsonb_populate_record(null::copy_version, k.version_row
      || jsonb_build_object('copy_id', cid, 'job_id', null, 'approved_at', null))).*
    on conflict do nothing;
  if k.to_review then
    -- Made for you: the new owner looks it over and accepts it (free), like any Preserve in review.
    update copy set status = 'review', updated_at = now() where id = cid;
    update copy_version set approved_at = null where copy_id = cid;
  else
    update copy_version set approved_at = now() where copy_id = cid and version = k.version;
    update copy set live_version = k.version, status = 'ready', updated_at = now() where id = cid;
    insert into serving_outbox (copy_id) values (cid) on conflict (copy_id) do update set queued_at = now();
  end if;
  update copy_clone set done_at = now() where copy_id = cid;
end $$;

-- Three tries, then the copy is marked failed and the team looks.
create or replace function fail_clone(cid text, why text) returns void language plpgsql security definer set search_path = public as $$
begin
  update copy_clone set error = left(why, 500) where copy_id = cid and done_at is null and tries >= 3;
  if found then update copy set status = 'failed', updated_at = now() where id = cid; end if;
end $$;
revoke execute on function clones_due(), finish_clone(text), fail_clone(text, text) from public, anon, authenticated;
grant execute on function clones_due(), finish_clone(text), fail_clone(text, text) to preserve_runner;

-- Made-for-you claim links (team only: run as the database owner, e.g. from the SQL editor). The Preserve must be
-- accepted in one of our studios so the claim page can show it. Gives the link token; the claim page is
-- https://app.preserve.studio/#/claim/<token>. Running it again for the same Preserve gives the same open link.
--   select make_outreach_gift('<copy id>', 'Harbor & Pine Studio');
create or replace function make_outreach_gift(cid text, for_name text, days int default 14, mail text default null) returns text language plpgsql security definer set search_path = public as $$
declare c copy; t text;
begin
  select * into c from copy where id = cid;
  if c.id is null or c.live_version is null or c.status not in ('ready', 'paused', 'archived') then raise exception 'not-giftable'; end if;
  if coalesce(trim(for_name), '') = '' then raise exception 'no-name'; end if;
  select token into t from gift where source_copy_id = cid and kind = 'outreach' and withdrawn_at is null
    and claimed_at is null and expires_at > now();
  if t is not null then return t; end if;
  update gift set withdrawn_at = now() where source_copy_id = cid and kind = 'outreach' and withdrawn_at is null and claimed_at is null;
  insert into gift (source_copy_id, person_name, email, carry_tour, carry_team, kind, expires_at)
    values (cid, trim(for_name), mail, false, false, 'outreach', now() + make_interval(days => greatest(days, 1)))
    returning token into t;
  perform gift_event('gift_sent', c.studio_id, cid, jsonb_build_object('to', trim(for_name), 'kind', 'outreach'));
  return t;
end $$;
revoke execute on function make_outreach_gift(text, text, int, text) from public, anon, authenticated;

-- Accept for a made-for-you copy is free. This is schema-payments.sql's approve_copy with one line added (marked);
-- keep the two the same when either changes. Loaded only once payments is in (schema-order.txt puts this file after).
do $do$ begin
  if to_regprocedure('accept_now(text, integer, text, uuid)') is null then return; end if;
  execute $f$
create or replace function approve_copy(cid text, ver int) returns void language plpgsql security definer set search_path = public as $$
declare c copy; s studio; q jsonb;
begin
  select * into c from copy where id = cid and is_member(studio_id);
  if c.id is null then raise exception 'not-found'; end if;
  select * into s from studio where id = c.studio_id for update;
  select * into c from copy where id = cid for update;
  if c.status <> 'review' then raise exception 'not-ready'; end if;
  if c.manual_review_at is not null then raise exception 'with-our-team'; end if;
  if not offer_open(cid) then raise exception 'offer-ended'; end if;
  if c.paid_with = 'claim' then perform accept_now(cid, ver, 'claim', null); return; end if;   -- schema-gifts.sql: made for you, free
  if s.plan = 'unlimited' then perform accept_now(cid, ver, 'unlimited', null); return; end if;
  if not paying() then perform accept_now(cid, ver, 'free', null); return; end if;
  if s.gift_preserves_left > 0 then
    update studio set gift_preserves_left = gift_preserves_left - 1 where id = s.id;
    perform accept_now(cid, ver, 'gift', null);
    return;
  end if;
  q := accept_quote(cid);
  if s.preserves_left > 0 and (q->>'pages_cents')::int = 0 then
    update studio set preserves_left = preserves_left - 1 where id = s.id;
    perform accept_now(cid, ver, 'balance', null);
    return;
  end if;
  raise exception 'payment-needed';
end $$;
  $f$;
end $do$;
