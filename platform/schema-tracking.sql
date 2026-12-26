-- Tracking for marketing (Jeremy, 2026-12-23/24, CMO briefing https://claude.ai/artifact/9EzPv8UADXMtu9E6DyjgRU):
-- where each studio came from, each person's steps through the funnel, and what a studio cost us before its first
-- Accept, so tactics can be compared on studios by source, cost before first Accept, running revenue and the share
-- of first-time acceptors who accept a second Preserve. Safe to run again.
--
-- How it fits together:
-- - The website (site/src/layouts/Base.astro) gives each browser a visitor id and remembers its FIRST landing (source,
--   partner code, referring site, page, time) plus every partner landing after it, in one first-party cookie on
--   .preserve.studio, so the app can read it too. Visitors in places that need consent first get no cookie (the list is
--   in site/functions/api/t.js), and only what they bring to the start is kept.
-- - The app hands that record to the database when a Preserve starts (signed in, or with just an email) and at
--   sign-in: attach_source_in keeps the first landing and never overwrites it, and adds partner landings it hasn't seen.
--   Partner credit (the payments thread) reads studio_source and partner_landing: earliest partner landing whose
--   60-day window is still open wins; a first landing that isn't a partner's blocks partner credit for good.
-- - funnel_event keeps one row per thing a person did. The funnel counts each person once per step (Jeremy, 12-23):
--   landing -> enter_url -> start -> review (any Preserve they started) -> accept (at least one they reviewed).
--   Outreach Preserves have their own path: emailed -> opened -> claimed -> accept. Checkout adds first_payment,
--   payment, unaccept and acquired (log_event, called by the payments code with the service key).
-- - A person is their studio once we know it, and their visitor id before that (visitor_studio joins the two).
-- - Views at the end are what the weekly scorecard reads.

create table if not exists track_settings (
  only_row boolean primary key default true check (only_row),
  -- Estimated runner cost of one Preserve job, per hour it runs (a standard-4 container makes two at a time).
  -- An estimate for the cost-before-Accept number; check against the Cloudflare bill.
  runner_usd_per_job_hour numeric not null default 0.20
);
insert into track_settings (only_row) values (true) on conflict do nothing;
alter table track_settings enable row level security;
revoke all on track_settings from anon, authenticated;

-- A studio's first landing, kept once and never changed.
create table if not exists studio_source (
  studio_id uuid primary key references studio (id) on delete cascade,
  visitor_id text,
  source text not null,          -- partner | outreach:<tactic> | linkedin | search | <referring site> | <utm source> | direct | unknown
  partner_code text,             -- set when the first landing came with a partner's link
  referrer_host text,
  landing_path text,
  campaign text,
  first_at timestamptz not null,
  recorded_at timestamptz not null default now(),
  recorded_by text not null      -- start | sign-in | outreach | gift | backfill
);
create index if not exists studio_source_source on studio_source (source);
alter table studio_source enable row level security;
revoke all on studio_source from anon, authenticated;

-- Every partner landing a studio's visitor made, in order (partner windows are 60 days; a lapsed window lets the next
-- partner landing start a fresh one).
create table if not exists partner_landing (
  studio_id uuid not null references studio (id) on delete cascade,
  partner_code text not null,
  at timestamptz not null,
  primary key (studio_id, partner_code, at)
);
alter table partner_landing enable row level security;
revoke all on partner_landing from anon, authenticated;

create table if not exists visitor_studio (
  visitor_id text not null,
  studio_id uuid not null references studio (id) on delete cascade,
  at timestamptz not null default now(),
  primary key (visitor_id, studio_id)
);
create index if not exists visitor_studio_studio on visitor_studio (studio_id);
alter table visitor_studio enable row level security;
revoke all on visitor_studio from anon, authenticated;

create table if not exists funnel_event (
  id bigserial primary key,
  at timestamptz not null default now(),
  step text not null check (step in ('landing', 'enter_url', 'start', 'review', 'accept', 'signed_up',
    'emailed', 'opened', 'claimed', 'first_payment', 'payment', 'unaccept', 'acquired', 'gift_sent', 'gift_claimed')),
  visitor_id text,
  studio_id uuid references studio (id) on delete set null,
  copy_id text,
  source text,
  partner_code text,
  detail jsonb not null default '{}'
);
create index if not exists funnel_event_step on funnel_event (step, at);
create index if not exists funnel_event_studio on funnel_event (studio_id, step);
create index if not exists funnel_event_visitor on funnel_event (visitor_id, step) where visitor_id is not null;
alter table funnel_event enable row level security;
revoke all on funnel_event from anon, authenticated;

-- The record the website keeps, made safe: { v: visitor id, f: { s, r, h, p, c, t }, p: [[code, t], ...] }.
-- t = milliseconds since 1970. Anything that doesn't fit is dropped, never an error: tracking must not stop a start.
create or replace function clean_vid(v text) returns text language sql immutable as $$
  select case when v ~ '^[A-Za-z0-9_-]{8,40}$' then v end
$$;
create or replace function clean_code(v text) returns text language sql immutable as $$
  select case when lower(v) ~ '^[a-z0-9][a-z0-9_-]{0,39}$' then lower(v) end
$$;
create or replace function clean_word(v text, n int) returns text language sql immutable as $$
  select nullif(left(regexp_replace(lower(coalesce(v, '')), '[^a-z0-9._/:-]+', '', 'g'), n), '')
$$;
-- A time from the record, kept to the last 400 days (a cookie's longest life) and never in the future.
create or replace function clean_ms(v jsonb) returns timestamptz language plpgsql stable as $$
declare t timestamptz;
begin
  if jsonb_typeof(v) <> 'number' then return null; end if;
  t := to_timestamp((v #>> '{}')::numeric / 1000);
  if t > now() + interval '5 minutes' or t < now() - interval '400 days' then return null; end if;
  return least(t, now());
exception when others then return null;
end $$;

-- Which source a first landing counts as.
create or replace function source_of(f jsonb) returns text language sql immutable as $$
  select case
    when clean_code(f ->> 'r') is not null then 'partner'
    when clean_word(f ->> 's', 40) is not null then clean_word(f ->> 's', 40)
    when clean_word(f ->> 'h', 80) ~ '(^|\.)linkedin\.com$|^lnkd\.in$' then 'linkedin'
    when clean_word(f ->> 'h', 80) ~ '(^|\.)(google|bing|duckduckgo|yahoo|ecosia)\.' then 'search'
    when clean_word(f ->> 'h', 80) is not null then clean_word(f ->> 'h', 80)
    else 'direct'
  end
$$;

-- Keep what the record says about this studio: the first landing once, partner landings not seen before, the visitor.
create or replace function attach_source_in(s uuid, src jsonb, how text) returns void language plpgsql security definer set search_path = public as $$
declare
  vid text; f jsonb; first_t timestamptz; item jsonb; code text; t timestamptz; n int := 0;
begin
  if s is null or src is null or jsonb_typeof(src) <> 'object' then return; end if;
  vid := clean_vid(src ->> 'v');
  f := case when jsonb_typeof(src -> 'f') = 'object' then src -> 'f' else '{}'::jsonb end;
  first_t := coalesce(clean_ms(f -> 't'), now());
  if vid is not null then
    insert into visitor_studio (visitor_id, studio_id) values (vid, s) on conflict do nothing;
    -- Steps this visitor took before we knew their studio now count for it.
    update funnel_event set studio_id = s where visitor_id = vid and studio_id is null;
  end if;
  if f <> '{}'::jsonb then
    insert into studio_source (studio_id, visitor_id, source, partner_code, referrer_host, landing_path, campaign, first_at, recorded_by)
    values (s, vid, source_of(f), clean_code(f ->> 'r'), clean_word(f ->> 'h', 80), left(coalesce(f ->> 'p', ''), 200), clean_word(f ->> 'c', 80), first_t, how)
    on conflict (studio_id) do nothing;
  end if;
  if jsonb_typeof(src -> 'p') = 'array' then
    for item in select * from jsonb_array_elements(src -> 'p') loop
      n := n + 1; exit when n > 20;
      if jsonb_typeof(item) <> 'array' then continue; end if;
      code := clean_code(item ->> 0); t := clean_ms(item -> 1);
      if code is null or t is null then continue; end if;
      insert into partner_landing (studio_id, partner_code, at) values (s, code, t) on conflict do nothing;
    end loop;
  end if;
  -- The first landing itself is a partner landing too.
  if clean_code(f ->> 'r') is not null then
    insert into partner_landing (studio_id, partner_code, at) values (s, clean_code(f ->> 'r'), first_t) on conflict do nothing;
  end if;
end $$;
revoke execute on function attach_source_in(uuid, jsonb, text) from public, anon, authenticated;

-- From the app, signed in: at sign-in and after a Preserve starts.
create or replace function record_source(src jsonb) returns void language plpgsql security definer set search_path = public as $$
begin
  perform attach_source_in(my_studio(), src, 'sign-in');
exception when others then return;   -- tracking never stops the app
end $$;
revoke execute on function record_source(jsonb) from public, anon;
grant execute on function record_source(jsonb) to authenticated;

-- From the app's waiting page after a start with just an email: the start's token says which studio (only the person
-- who started it has it).
create or replace function record_source_for_start(tok text, src jsonb) returns void language plpgsql security definer set search_path = public as $$
declare s uuid;
begin
  select c.studio_id into s from email_start e join copy c on c.id = e.copy_id where e.token = tok;
  perform attach_source_in(s, src, 'start');
exception when others then return;
end $$;
revoke execute on function record_source_for_start(text, jsonb) from public;
grant execute on function record_source_for_start(text, jsonb) to anon, authenticated;

-- Steps a visitor takes before we know who they are: a landing on the website, an address typed into it or into the
-- app. From the website (site/functions/api/t.js) and the app, with the publishable key.
create or replace function track_visit(step text, src jsonb, page text default null) returns void language plpgsql security definer set search_path = public as $$
declare vid text; f jsonb; s uuid;
begin
  if step not in ('landing', 'enter_url') or src is null or jsonb_typeof(src) <> 'object' then return; end if;
  vid := clean_vid(src ->> 'v');
  f := case when jsonb_typeof(src -> 'f') = 'object' then src -> 'f' else '{}'::jsonb end;
  if vid is null and f = '{}'::jsonb then return; end if;
  -- Signed in: the step is this person's studio's.
  s := case when auth.uid() is not null then my_studio() end;
  insert into funnel_event (step, visitor_id, studio_id, source, partner_code, detail)
  values (step, vid, s, source_of(f), clean_code(f ->> 'r'),
    jsonb_strip_nulls(jsonb_build_object('page', left(page, 200), 'referrer', clean_word(f ->> 'h', 80), 'campaign', clean_word(f ->> 'c', 80))));
exception when others then return;
end $$;
revoke execute on function track_visit(text, jsonb, text) from public;
grant execute on function track_visit(text, jsonb, text) to anon, authenticated;

-- A signed-in step on one Preserve of their own: opening it in review.
create or replace function track_step(step text, cid text) returns void language plpgsql security definer set search_path = public as $$
declare s uuid;
begin
  if step <> 'review' then return; end if;
  select studio_id into s from copy where id = cid and status = 'review' and is_member(studio_id);
  if s is null then return; end if;
  -- Once per Preserve is enough: the funnel asks whether a person ever reviewed one.
  if exists (select 1 from funnel_event e where e.step = 'review' and e.copy_id = cid) then return; end if;
  insert into funnel_event (step, studio_id, copy_id) values ('review', s, cid);
exception when others then return;
end $$;
revoke execute on function track_step(text, text) from public, anon;
grant execute on function track_step(text, text) to authenticated;

-- Outreach Preserves (Jeremy, 2026-12-23): made for a designer before they have an account, then emailed to them.
-- Called by whoever sends (Claude, with the service key): 'emailed' when the email goes, 'opened' when they open
-- the Preserve. The first email also records where the studio came from: outreach, by tactic.
create or replace function log_outreach(cid text, step text, tactic text default null) returns void language plpgsql security definer set search_path = public as $$
declare s uuid;
begin
  if step not in ('emailed', 'opened') then raise exception 'bad-step'; end if;
  select studio_id into s from copy where id = cid;
  if s is null then raise exception 'not-found'; end if;
  if step = 'opened' and exists (select 1 from funnel_event e where e.step = 'opened' and e.copy_id = cid) then return; end if;
  insert into funnel_event (step, studio_id, copy_id, source, detail)
  values (step, s, cid, 'outreach:' || coalesce(clean_word(tactic, 40), 'other'), jsonb_strip_nulls(jsonb_build_object('tactic', clean_word(tactic, 40))));
  if step = 'emailed' then
    insert into studio_source (studio_id, source, first_at, recorded_by)
    values (s, 'outreach:' || coalesce(clean_word(tactic, 40), 'other'), now(), 'outreach')
    on conflict (studio_id) do nothing;
  end if;
end $$;
revoke execute on function log_outreach(text, text, text) from public, anon, authenticated;

-- Steps from checkout (the payments code, with the service key): first_payment (a studio's first), payment (each later
-- one, packs included), unaccept (money back), acquired (first payment past its Unaccept window). From collaborator
-- gifts: gift_sent (on the giver's studio, detail {"to": <email>}) and gift_claimed (on the claimer's studio, detail
-- {"from": <giver studio id>}); a gifted claimer counts as activated, not acquired. detail carries the
-- amount in cents ({"cents": 7500}) so revenue adds up by studio and source.
create or replace function log_event(step text, s uuid, cid text default null, detail jsonb default '{}') returns void language plpgsql security definer set search_path = public as $$
begin
  if step not in ('first_payment', 'payment', 'unaccept', 'acquired', 'gift_sent', 'gift_claimed') then raise exception 'bad-step'; end if;
  insert into funnel_event (step, studio_id, copy_id, detail) values (step, s, cid, coalesce(detail, '{}'));
  -- A collaborator who claims a gifted Preserve came from the giver: gift:<giver studio>, unless the studio already
  -- has a first landing of its own (that one is kept for good).
  if step = 'gift_claimed' and s is not null and detail ->> 'from' ~ '^[0-9a-f-]{36}$' then
    insert into studio_source (studio_id, source, first_at, recorded_by)
    values (s, 'gift:' || (detail ->> 'from'), now(), 'gift')
    on conflict (studio_id) do nothing;
  end if;
end $$;
revoke execute on function log_event(text, uuid, text, jsonb) from public, anon, authenticated;

-- Steps the database sees for itself: a Preserve starts, a Preserve is accepted, a person signs in for the first
-- time, a guest studio (a Preserve started with just an email, or made for them) is claimed.
create or replace function track_copy_start() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into funnel_event (step, studio_id, copy_id, detail) values ('start', new.studio_id, new.id, jsonb_build_object('url', left(new.source_url, 300)));
  return new;
exception when others then return new;
end $$;
drop trigger if exists track_copy_start on copy;
create trigger track_copy_start after insert on copy for each row execute function track_copy_start();

create or replace function track_accept() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.approved_at is not null and old.approved_at is null then
    insert into funnel_event (step, studio_id, copy_id, detail)
    select 'accept', c.studio_id, c.id, jsonb_build_object('version', new.version) from copy c where c.id = new.copy_id;
  end if;
  return new;
exception when others then return new;
end $$;
drop trigger if exists track_accept on copy_version;
create trigger track_accept after update of approved_at on copy_version for each row execute function track_accept();

create or replace function track_member() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.role = 'owner' then insert into funnel_event (step, studio_id) values ('signed_up', new.studio_id); end if;
  return new;
exception when others then return new;
end $$;
drop trigger if exists track_member on studio_member;
create trigger track_member after insert on studio_member for each row execute function track_member();

create or replace function track_claim() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.pending_email is not null and new.pending_email is null then
    insert into funnel_event (step, studio_id) values ('claimed', new.id);
  end if;
  return new;
exception when others then return new;
end $$;
drop trigger if exists track_claim on studio;
create trigger track_claim after update of pending_email on studio for each row execute function track_claim();

-- What a Preserve cost us to make, estimated: runner time for each job at the set rate, plus the AI spend the first
-- copy's fixing records (copy_job.verdict -> info -> autoFix -> usd).
create or replace view copy_cost as
select j.copy_id, c.studio_id,
  sum(coalesce(extract(epoch from (j.finished_at - j.started_at)) / 3600, 0) * (select runner_usd_per_job_hour from track_settings))::numeric(10, 3) as runner_usd,
  sum(coalesce((j.verdict -> 'info' -> 'autoFix' ->> 'usd')::numeric, 0))::numeric(10, 3) as ai_usd,
  min(j.queued_at) as first_job_at
from copy_job j join copy c on c.id = j.copy_id
group by j.copy_id, c.studio_id;

-- One row per studio: its source, when it first accepted and accepted again, what it cost before its first Accept,
-- and what it has paid (from checkout's events, once they exist).
create or replace view studio_scorecard as
with acc as (
  select studio_id, at, row_number() over (partition by studio_id order by at) as n
  from (select coalesce(c.studio_id, e.studio_id) as studio_id, e.copy_id, min(e.at) as at from funnel_event e left join copy c on c.id = e.copy_id
        where e.step = 'accept' group by 1, 2) a where studio_id is not null
), firsts as (
  select studio_id, max(at) filter (where n = 1) as first_accept_at, max(at) filter (where n = 2) as second_accept_at, count(*) as accepts
  from acc group by studio_id
), cost as (
  select cc.studio_id, sum(cc.runner_usd + cc.ai_usd) as cost_usd
  from copy_cost cc left join firsts f on f.studio_id = cc.studio_id
  where f.first_accept_at is null or cc.first_job_at <= f.first_accept_at
  group by cc.studio_id
), paid as (
  select studio_id,
    coalesce(sum((detail ->> 'cents')::numeric) filter (where step in ('first_payment', 'payment')), 0) - coalesce(sum((detail ->> 'cents')::numeric) filter (where step = 'unaccept'), 0) as cents,
    min(at) filter (where step = 'acquired') as acquired_at
  from funnel_event where step in ('first_payment', 'payment', 'unaccept', 'acquired') and studio_id is not null group by studio_id
)
select s.id as studio_id, s.created_at,
  coalesce(ss.source, 'unknown') as source, ss.partner_code as first_partner, ss.first_at as first_landing_at,
  f.first_accept_at, f.second_accept_at, coalesce(f.accepts, 0) as accepts,
  round(coalesce(cost.cost_usd, 0), 2) as cost_before_first_accept_usd,
  round(coalesce(paid.cents, 0) / 100.0, 2) as revenue_usd, paid.acquired_at
from studio s
left join studio_source ss on ss.studio_id = s.id
left join firsts f on f.studio_id = s.id
left join cost on cost.studio_id = s.id
left join paid on paid.studio_id = s.id;

-- The funnel, one row per person: a studio once we know it, a visitor before that. The time of their first landing
-- and of the first time they reached each step; a later step counts even if an earlier one wasn't seen (someone who
-- came straight to the app has no landing on the website).
create or replace view funnel_person as
with keyed as (
  select e.*, coalesce('s:' || coalesce(c.studio_id, e.studio_id, vs.studio_id)::text, 'v:' || e.visitor_id) as who,
    coalesce(c.studio_id, e.studio_id, vs.studio_id) as sid
  from funnel_event e
  left join copy c on c.id = e.copy_id
  left join lateral (select studio_id from visitor_studio v where v.visitor_id = e.visitor_id order by at limit 1) vs on e.studio_id is null
)
select k.who, max(k.sid::text)::uuid as studio_id,
  coalesce(max(ss.source), (array_agg(k.source order by k.at) filter (where k.step = 'landing'))[1], 'unknown') as source,
  min(k.at) filter (where k.step = 'landing') as landing_at,
  min(k.at) filter (where k.step = 'enter_url') as enter_url_at,
  min(k.at) filter (where k.step = 'start') as start_at,
  min(k.at) filter (where k.step = 'review') as review_at,
  min(k.at) filter (where k.step = 'accept') as accept_at,
  min(k.at) filter (where k.step = 'emailed') as emailed_at,
  min(k.at) filter (where k.step = 'opened') as opened_at,
  min(k.at) filter (where k.step = 'claimed') as claimed_at,
  min(k.at) as first_seen_at
from keyed k left join studio_source ss on ss.studio_id = k.sid
where k.who is not null
group by k.who;

-- The self-serve funnel by week of first sight and source: how many people reached each step.
create or replace view funnel_weekly as
select date_trunc('week', first_seen_at)::date as week, source,
  count(*) filter (where landing_at is not null) as landed,
  count(*) filter (where enter_url_at is not null or start_at is not null) as entered_url,
  count(*) filter (where start_at is not null) as started,
  count(*) filter (where review_at is not null) as reviewed,
  count(*) filter (where accept_at is not null) as accepted
from funnel_person where emailed_at is null
group by 1, 2;

-- The outreach path by week emailed and tactic.
create or replace view outreach_weekly as
select date_trunc('week', emailed_at)::date as week, source as tactic,
  count(*) as emailed,
  count(*) filter (where opened_at is not null) as opened,
  count(*) filter (where claimed_at is not null) as claimed,
  count(*) filter (where accept_at is not null) as accepted
from funnel_person where emailed_at is not null
group by 1, 2;

-- First to second Accept (Jeremy, 2026-12-23): studios by month of their first Accept and source, and how many
-- accepted a second Preserve within 30, 60 and 90 days, and ever.
create or replace view accept_cohort as
select date_trunc('month', first_accept_at)::date as cohort_month, source,
  count(*) as first_acceptors,
  count(*) filter (where second_accept_at <= first_accept_at + interval '30 days') as second_within_30d,
  count(*) filter (where second_accept_at <= first_accept_at + interval '60 days') as second_within_60d,
  count(*) filter (where second_accept_at <= first_accept_at + interval '90 days') as second_within_90d,
  count(*) filter (where second_accept_at is not null) as second_ever,
  round(avg(cost_before_first_accept_usd), 2) as avg_cost_before_first_accept_usd,
  sum(revenue_usd) as revenue_usd
from studio_scorecard where first_accept_at is not null
group by 1, 2;

revoke all on copy_cost, studio_scorecard, funnel_person, funnel_weekly, outreach_weekly, accept_cohort from anon, authenticated;

-- Steps before today's tracking, from what the database already knows: each Preserve's start and Accept, once.
insert into funnel_event (at, step, studio_id, copy_id, detail)
select c.created_at, 'start', c.studio_id, c.id, '{"backfill": true}'::jsonb from copy c
where not exists (select 1 from funnel_event e where e.step = 'start' and e.copy_id = c.id);
insert into funnel_event (at, step, studio_id, copy_id, detail)
select v.approved_at, 'accept', c.studio_id, c.id, jsonb_build_object('version', v.version, 'backfill', true)
from copy_version v join copy c on c.id = v.copy_id
where v.approved_at is not null
  and not exists (select 1 from funnel_event e where e.step = 'accept' and e.copy_id = c.id and (e.detail ->> 'version')::int = v.version);

-- Email numbers (Jeremy, 2026-12-24): opens, clicks and unsubscribes, as counts and rates, by kind of email, tactic and
-- week; bounces and spam complaints beside them. Every email we send through Resend is logged here with Resend's id
-- (email_send); Resend's delivery reports arrive at the host's /resend-webhook (platform/host/src/email-track.js) and
-- land in email_event, once each; unsubscribes come from our own one-click link and header (/unsubscribe).
-- Open and click tracking is a per-domain switch in Resend: on for outreach and marketing, off for product emails
-- (sign-in links, "Preserve is ready"), which report delivered, bounced and complained only. Opens are inflated by
-- mail apps that open every message for privacy (Apple Mail), so clicks are the number to trust.
create table if not exists email_send (
  send_id text primary key,       -- our own id, made before sending, so the unsubscribe link can carry it
  resend_id text unique,          -- Resend's id for the email, from its answer
  kind text not null,             -- ready | refine | outreach | marketing | alert | ...
  tactic text,                    -- for outreach and marketing: congrats | audit | partner | template-seller | ...
  email text not null,
  studio_id uuid references studio (id) on delete set null,
  copy_id text,
  sent_at timestamptz not null default now()
);
create index if not exists email_send_kind on email_send (kind, sent_at);
create index if not exists email_send_email on email_send (email);
alter table email_send enable row level security;
revoke all on email_send from anon, authenticated;

create table if not exists email_event (
  id bigserial primary key,
  hook_id text unique,            -- Resend's delivery id for the report, so a report sent twice counts once
  resend_id text not null,
  type text not null check (type in ('delivered', 'delivery_delayed', 'opened', 'clicked', 'bounced', 'complained', 'failed', 'suppressed', 'unsubscribed')),
  at timestamptz not null default now(),
  link text
);
create index if not exists email_event_send on email_event (resend_id, type);
alter table email_event enable row level security;
revoke all on email_event from anon, authenticated;

-- Addresses that asked for no more outreach or marketing email. Product emails about their own Preserves still go.
create table if not exists email_unsubscribe (
  email text primary key,
  at timestamptz not null default now(),
  via text not null,              -- link | one-click | complaint | by-hand
  resend_id text
);
alter table email_unsubscribe enable row level security;
revoke all on email_unsubscribe from anon, authenticated;

create or replace function record_email_send(sid text, rid text, k text, tac text, em text, s uuid default null, cid text default null) returns void language sql security definer set search_path = public as $$
  insert into email_send (send_id, resend_id, kind, tactic, email, studio_id, copy_id)
  values (sid, rid, clean_word(k, 40), clean_word(tac, 40), lower(trim(em)), s, cid)
  on conflict (send_id) do nothing;
$$;

create or replace function record_email_event(hid text, rid text, typ text, at_ timestamptz, lnk text default null) returns void language plpgsql security definer set search_path = public as $$
declare e text;
begin
  if typ not in ('delivered', 'delivery_delayed', 'opened', 'clicked', 'bounced', 'complained', 'failed', 'suppressed') or rid is null then return; end if;
  insert into email_event (hook_id, resend_id, type, at, link) values (hid, rid, typ, coalesce(at_, now()), left(lnk, 500))
  on conflict (hook_id) do nothing;
  -- A spam complaint is the strongest unsubscribe there is.
  if typ = 'complained' then
    select email into e from email_send where resend_id = rid;
    if e is not null then insert into email_unsubscribe (email, via, resend_id) values (e, 'complaint', rid) on conflict do nothing; end if;
  end if;
end $$;

-- From the unsubscribe link or header: our id for the email (signed by the host), which says who and which email.
create or replace function unsubscribe_email(sid text, how text) returns text language plpgsql security definer set search_path = public as $$
declare e text; rid text;
begin
  select email, resend_id into e, rid from email_send where send_id = sid;
  if e is null then return null; end if;
  insert into email_unsubscribe (email, via, resend_id) values (e, case when how = 'one-click' then 'one-click' else 'link' end, rid) on conflict do nothing;
  if rid is not null and not exists (select 1 from email_event where resend_id = rid and type = 'unsubscribed') then
    insert into email_event (resend_id, type) values (rid, 'unsubscribed');
  end if;
  return e;
end $$;

-- Before any outreach or marketing send.
create or replace function may_email(em text) returns boolean language sql stable security definer set search_path = public as $$
  select not exists (select 1 from email_unsubscribe where email = lower(trim(em)))
$$;

revoke execute on function record_email_send(text, text, text, text, text, uuid, text), record_email_event(text, text, text, timestamptz, text),
  unsubscribe_email(text, text), may_email(text) from public, anon, authenticated;
grant execute on function record_email_send(text, text, text, text, text, uuid, text), record_email_event(text, text, text, timestamptz, text),
  unsubscribe_email(text, text), may_email(text) to preserve_runner;

-- Counts and rates by week sent, kind and tactic. Each email counts once per kind of event (an email opened five times
-- is one open). Rates are out of emails delivered; click-to-open is clicks out of opens.
create or replace view email_weekly as
with per as (
  select s.send_id, s.kind, s.tactic, s.sent_at,
    bool_or(e.type = 'delivered') as delivered, bool_or(e.type = 'opened') as opened, bool_or(e.type = 'clicked') as clicked,
    bool_or(e.type = 'unsubscribed') as unsubscribed, bool_or(e.type = 'bounced') as bounced, bool_or(e.type = 'complained') as complained
  from email_send s left join email_event e on e.resend_id = s.resend_id
  group by s.send_id, s.kind, s.tactic, s.sent_at
)
select date_trunc('week', sent_at)::date as week, kind, coalesce(tactic, '') as tactic,
  count(*) as sent,
  count(*) filter (where delivered) as delivered,
  count(*) filter (where opened) as opened,
  count(*) filter (where clicked) as clicked,
  count(*) filter (where unsubscribed) as unsubscribed,
  count(*) filter (where bounced) as bounced,
  count(*) filter (where complained) as complained,
  round(100.0 * count(*) filter (where opened) / nullif(count(*) filter (where delivered), 0), 1) as open_rate_pct,
  round(100.0 * count(*) filter (where clicked) / nullif(count(*) filter (where delivered), 0), 1) as click_rate_pct,
  round(100.0 * count(*) filter (where clicked) / nullif(count(*) filter (where opened), 0), 1) as click_to_open_pct,
  round(100.0 * count(*) filter (where unsubscribed) / nullif(count(*) filter (where delivered), 0), 1) as unsubscribe_rate_pct,
  round(100.0 * count(*) filter (where bounced) / nullif(count(*), 0), 1) as bounce_rate_pct,
  round(100.0 * count(*) filter (where complained) / nullif(count(*) filter (where delivered), 0), 2) as complaint_rate_pct
from per group by 1, 2, 3;
revoke all on email_weekly from anon, authenticated;
