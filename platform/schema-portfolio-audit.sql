-- The free Portfolio Audit (plan https://claude.ai/artifact/EFnZC3XkiCyNZVnWwQTT4B): a designer gives an email and a
-- portfolio address on preserve.studio; the runner checks each client project in it against how it looked at launch
-- (harness/portfolio-audit.mjs) and the results go back by email as a private report page. Safe to run again.
-- Undo: drop table portfolio_audit, audit_settings; drop function request_portfolio_audit, claim_portfolio_audit,
-- portfolio_audit_report, approve_portfolio_audit.
--
-- How it fits together:
-- - The host (platform/host/src/portfolio-audit.js) is the only caller of request_portfolio_audit, after its bot check.
--   The function holds the caps: one audit per address a day, three per network address a day, and a daily total.
--   Past the daily total a request waits (state 'waiting') and is taken the next day; nothing is refused for it.
-- - A portfolio audited in the last week is not audited again: the new request reuses that result (reuse_of).
-- - The runner takes requests with claim_portfolio_audit, runs the audit, and writes the result. With
--   audit_settings.review_first on, a finished report waits ('review') until Jeremy approves it; otherwise it is ready
--   to send ('ready'). The host's minute check sends ready reports and marks them 'sent'.
-- - The report page reads a report by its secret alone (portfolio_audit_report), until it expires after 90 days.

create table if not exists audit_settings (
  only_row boolean primary key default true check (only_row),
  paused boolean not null default false,
  per_email_day int not null default 1,     -- audits for one address in 24 hours
  per_ip_day int not null default 3,        -- audits from one network address in 24 hours
  per_day int not null default 20,          -- audits run in 24 hours (Jeremy 12-26: 20 to keep costs down while we learn); more wait
  reuse_days int not null default 7,        -- a portfolio audited this recently is not audited again
  review_first boolean not null default true -- every report waits for Jeremy's approval before it is emailed
);
insert into audit_settings (only_row) values (true) on conflict do nothing;
-- Results emails go out only for reports approved (or finished) after this time; null keeps them off, and turning them
-- on never emails old reports.
alter table audit_settings add column if not exists emails_from timestamptz;
-- Each audit makes one Preserve for the designer (Jeremy, 2026-12-26): the best site still as built on Squarespace.
alter table audit_settings add column if not exists make_preserve boolean not null default true;
alter table audit_settings enable row level security;
revoke all on audit_settings from anon, authenticated;

create table if not exists portfolio_audit (
  id            uuid primary key default gen_random_uuid(),
  secret        text not null unique default (replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')),
  email         text not null,
  portfolio     text not null check (length(portfolio) <= 500),
  portfolio_key text not null,               -- host and path, lower case, for reuse
  ip_hash       text,
  source        jsonb not null default '{}', -- where they came from (page, ?from=, utm), country, consent wording shown
  state         text not null default 'queued' check (state in ('queued', 'waiting', 'working', 'review', 'ready', 'sent', 'failed')),
  reuse_of      uuid references portfolio_audit (id) on delete set null,
  requested_at  timestamptz not null default now(),
  started_at    timestamptz,
  finished_at   timestamptz,
  approved_at   timestamptz,
  sent_at       timestamptz,
  expires_at    timestamptz not null default now() + interval '90 days',
  worker_id     text,
  lease_until   timestamptz,
  tries         int not null default 0,
  result        jsonb,                       -- projects with category, reason, client, addresses, picture names
  counts        jsonb,                       -- projects per category
  cost          numeric(8, 4),               -- AI spend in dollars
  error         text,                        -- said to the designer
  internal      text                         -- for us
);
-- The audit's one Preserve (make_audit_preserve below).
-- Jeremy's quick check (2026-12-26): every results email, with its Preserve, waits for him until the automatic checks
-- predict Accept-ready 95% of the time. review_emailed_at: his review email went; review_outcome: what he chose;
-- preserve_predicted: the Preserve was ready to accept by our checks when he looked (in review, not held for our team).
alter table portfolio_audit add column if not exists review_emailed_at timestamptz;
alter table portfolio_audit add column if not exists reviewed_at timestamptz;
alter table portfolio_audit add column if not exists review_outcome text check (review_outcome in ('approved', 'no_preserve', 'held'));
alter table portfolio_audit add column if not exists preserve_predicted boolean;
alter table portfolio_audit add column if not exists preserve_copy text references copy (id) on delete set null;
alter table portfolio_audit add column if not exists preserve_site int;   -- which project in result.projects
create index if not exists portfolio_audit_email on portfolio_audit (email, requested_at);
create index if not exists portfolio_audit_ip on portfolio_audit (ip_hash, requested_at);
create index if not exists portfolio_audit_key on portfolio_audit (portfolio_key, finished_at);
create index if not exists portfolio_audit_state on portfolio_audit (state, requested_at);
alter table portfolio_audit enable row level security;
revoke all on portfolio_audit from anon, authenticated;

-- 'www.studio.com/work/' and 'https://studio.com/work' are the same portfolio.
create or replace function portfolio_key(u text) returns text language sql immutable as $$
  select lower(regexp_replace(regexp_replace(regexp_replace(btrim(u), '^https?://', '', 'i'), '^www\.', '', 'i'), '[/?#]+$', ''))
$$;

-- Ask for an audit (the host, after its bot check). Answers { id, state } or raises one of: audits-paused, bad-email,
-- bad-url, email-limit, ip-limit.
create or replace function request_portfolio_audit(em text, url text, ip_key text, src jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  e text := clean_email(em);
  u text := btrim(coalesce(url, ''));
  host text;
  lim audit_settings;
  prev portfolio_audit;
  ran int;
  r portfolio_audit;
begin
  select * into lim from audit_settings for update;   -- one at a time, so two can't both take the last place
  if lim.paused then raise exception 'audits-paused'; end if;
  if e is null then raise exception 'bad-email'; end if;
  if u !~* '^https?://' then u := 'https://' || u; end if;
  host := lower(substring(u from '^https?://([^/:?#]+)'));
  if length(u) > 500 or host is null or host !~ '^[a-z0-9.-]+\.[a-z]{2,}$' or host ~ '(^|\.)(localhost|local|internal|lan|home|corp)$'
     or host ~ '^[0-9.]+$' or u ~ '^https?://[^/]*@' or u ~ '^https?://[^/]+:[0-9]+' then raise exception 'bad-url'; end if;
  if (select count(*) from portfolio_audit where email = e and requested_at > now() - interval '24 hours') >= lim.per_email_day then raise exception 'email-limit'; end if;
  if ip_key is not null and (select count(*) from portfolio_audit where ip_hash = ip_key and requested_at > now() - interval '24 hours') >= lim.per_ip_day then raise exception 'ip-limit'; end if;
  select * into prev from portfolio_audit
    where portfolio_key = portfolio_key(u) and state in ('review', 'ready', 'sent') and reuse_of is null and finished_at > now() - make_interval(days => lim.reuse_days)
    order by finished_at desc limit 1;
  if prev.id is not null then
    insert into portfolio_audit (email, portfolio, portfolio_key, ip_hash, source, state, reuse_of, started_at, finished_at, approved_at, result, counts, cost)
    values (e, u, portfolio_key(u), ip_key, coalesce(src, '{}'), case when prev.approved_at is null and lim.review_first then 'review' else 'ready' end,
            prev.id, now(), now(), prev.approved_at, prev.result, prev.counts, 0)
    returning * into r;
    return jsonb_build_object('id', r.id, 'state', r.state, 'reused', true);
  end if;
  ran := (select count(*) from portfolio_audit where reuse_of is null and requested_at > now() - interval '24 hours' and state <> 'waiting');
  insert into portfolio_audit (email, portfolio, portfolio_key, ip_hash, source, state)
  values (e, u, portfolio_key(u), ip_key, coalesce(src, '{}'), case when ran >= lim.per_day then 'waiting' else 'queued' end)
  returning * into r;
  return jsonb_build_object('id', r.id, 'state', r.state);
end $$;
revoke execute on function request_portfolio_audit(text, text, text, jsonb) from public, anon, authenticated;

-- The runner takes the next audit, with a lease. A waiting one is taken once the last 24 hours have room. One whose
-- runner died twice fails, and its designer is told we couldn't finish it.
create or replace function claim_portfolio_audit(worker text, lease_seconds int default 900)
returns table (id uuid, portfolio text, tries int)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare lim audit_settings; ran int;
begin
  select * into lim from audit_settings;
  update portfolio_audit a set state = 'failed', finished_at = now(), worker_id = null, lease_until = null,
    error = 'We couldn’t finish your audit. We’ve logged it and will look into it.'
  where a.state = 'working' and a.lease_until < now() and a.tries >= 2;
  ran := (select count(*) from portfolio_audit a where a.reuse_of is null and a.started_at > now() - interval '24 hours');
  return query
  update portfolio_audit a set state = 'working', worker_id = worker, started_at = coalesce(a.started_at, now()),
    lease_until = now() + make_interval(secs => lease_seconds), tries = a.tries + 1
  where a.id = (select b.id from portfolio_audit b
                where not lim.paused and (b.state = 'queued' or (b.state = 'working' and b.lease_until < now())
                       or (b.state = 'waiting' and ran < lim.per_day))
                order by (b.state = 'waiting'), b.requested_at limit 1 for update skip locked)
  returning a.id, a.portfolio, a.tries;
end $$;
revoke execute on function claim_portfolio_audit(text, int) from public, anon, authenticated;

-- The report page, by its secret: the portfolio, when it was checked, and each project's result. Nothing about who
-- asked. A report not yet sent, or past its 90 days, is not shown.
alter table studio add column if not exists beta_at timestamptz;   -- set when the audit Preserve is accepted (below)
create or replace function portfolio_audit_report(s text) returns jsonb language sql stable security definer set search_path = public as $$
  select case when a.id is null then null else jsonb_build_object(
    'portfolio', a.portfolio, 'checked', coalesce(o.finished_at, a.finished_at), 'counts', a.counts, 'projects', a.result -> 'projects',
    'files', coalesce(a.reuse_of, a.id), 'preserveSite', case when a.review_outcome is distinct from 'no_preserve' and pc.status in ('review', 'ready', 'paused', 'archived') and (pc.status <> 'review' or pc.manual_review_at is null) then a.preserve_site end,
    'inBeta', st.beta_at is not null) end
  from portfolio_audit a left join portfolio_audit o on o.id = a.reuse_of left join copy pc on pc.id = a.preserve_copy left join studio st on st.id = pc.studio_id
  where a.secret = s and a.state = 'sent' and a.expires_at > now()
$$;
grant execute on function portfolio_audit_report(text) to anon, authenticated;

-- The audit's one Preserve (Jeremy, 2026-12-26: every results email carries one accept-ready Preserve). After the
-- runner writes the result, it calls make_audit_preserve: the first site still as built on Squarespace (then the first
-- with only small changes), homepage only, made in the designer's studio, or a guest studio for the email until they
-- sign in (schema-email-start.sql, the same way as starting a Preserve by email). The results email carries it, so
-- its own "ready" email is marked done at once (and re-stamped when the results email goes). Nothing is made when no site fits, when it's switched off, or when a
-- studio cap refuses; the audit goes on without it.

create or replace function make_audit_preserve(aid uuid) returns text language plpgsql security definer set search_path = public as $$
declare a portfolio_audit; pick record; st record; cid text;
begin
  select * into a from portfolio_audit where id = aid for update;
  if a.id is null or a.preserve_copy is not null or a.reuse_of is not null or not (select make_preserve from audit_settings) then return a.preserve_copy; end if;
  select (p.n - 1)::int as i, p.v ->> 'liveUrl' as url into pick
    from jsonb_array_elements(coalesce(a.result -> 'projects', '[]')) with ordinality p(v, n)
    where p.v ->> 'platform' = 'Squarespace' and p.v ->> 'category' in ('intact', 'small_changes') and p.v ->> 'liveUrl' ~* '^https?://'
    order by (p.v ->> 'category' = 'intact') desc, p.n limit 1;
  if pick.url is null then return null; end if;
  begin
    select * into st from studio_for_email(a.email, true);
    cid := request_copy_in(st.sid, st.pid, pick.url);
  exception when others then
    update portfolio_audit set internal = left(coalesce(internal || ' ', '') || 'no Preserve: ' || sqlerrm, 500) where id = aid;
    return null;
  end;
  update copy set ready_emailed_at = now() where id = cid;
  update portfolio_audit set preserve_copy = cid, preserve_site = pick.i where id = aid;
  return cid;
end $$;
revoke execute on function make_audit_preserve(uuid) from public, anon, authenticated;

-- Jeremy's review: one email per finished audit once its Preserve is made (or failed, or an hour has passed), then
-- his choice on the review page: approved (send as is), no_preserve (send without the Preserve), held (don't send).
create or replace function audit_review_outbox() returns table (id uuid, portfolio text, email text, counts jsonb, preserve_copy text, preserve_status text, preserve_held boolean, preserve_title text, preserve_url text)
language sql stable security definer set search_path = public as $$
  select a.id, a.portfolio, a.email, a.counts, c.id, c.status, c.manual_review_at is not null, c.title, c.source_url
  from portfolio_audit a left join copy c on c.id = a.preserve_copy
  where a.state = 'review' and a.review_emailed_at is null
    and (c.id is null or c.status <> 'processing' or a.finished_at < now() - interval '1 hour')
  order by a.finished_at limit 20
$$;
create or replace function mark_audit_review_emailed(aid uuid) returns void language sql security definer set search_path = public as $$
  update portfolio_audit set review_emailed_at = now() where id = aid;
$$;
-- What the review page shows.
create or replace function audit_for_review(aid uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', a.id, 'state', a.state, 'email', a.email, 'portfolio', a.portfolio, 'counts', a.counts, 'projects', a.result -> 'projects',
    'files', coalesce(a.reuse_of, a.id), 'secret', a.secret, 'preserveSite', a.preserve_site, 'outcome', a.review_outcome, 'cost', a.cost,
    'preserve', case when c.id is null then null else jsonb_build_object('id', c.id, 'status', c.status, 'held', c.manual_review_at is not null,
      'title', c.title, 'url', c.source_url) end)
  from portfolio_audit a left join copy c on c.id = a.preserve_copy where a.id = aid
$$;
create or replace function review_portfolio_audit(aid uuid, outcome text) returns text language plpgsql security definer set search_path = public as $$
declare a portfolio_audit; c copy;
begin
  if outcome not in ('approved', 'no_preserve', 'held') then raise exception 'bad-outcome'; end if;
  select * into a from portfolio_audit where id = aid for update;
  if a.id is null then raise exception 'not-found'; end if;
  if a.state <> 'review' then return a.state; end if;   -- already chosen (a second tap changes nothing)
  select * into c from copy where id = a.preserve_copy;
  update portfolio_audit set reviewed_at = now(), review_outcome = outcome,
    preserve_predicted = case when c.id is null then null else c.status = 'review' and c.manual_review_at is null end,
    state = case when outcome = 'held' then 'failed' else 'ready' end,
    approved_at = case when outcome = 'held' then null else now() end,
    review_emailed_at = coalesce(review_emailed_at, now())
  where id = aid;
  return case when outcome = 'held' then 'failed' else 'ready' end;
end $$;
-- The old one-step approval, kept for scripts.
create or replace function approve_portfolio_audit(aid uuid) returns void language sql security definer set search_path = public as $$
  select review_portfolio_audit(aid, 'approved');
$$;
revoke execute on function approve_portfolio_audit(uuid), review_portfolio_audit(uuid, text), audit_for_review(uuid), audit_review_outbox(), mark_audit_review_emailed(uuid) from public, anon, authenticated;

-- How often Jeremy sends the Preserve as is, when our checks called it ready to accept: the 95% that ends his check.
create or replace view audit_review_stats as
  select count(*) filter (where review_outcome is not null) as reviewed,
    count(*) filter (where review_outcome = 'approved') as approved_as_is,
    count(*) filter (where preserve_predicted) as predicted_ready,
    count(*) filter (where preserve_predicted and review_outcome = 'approved') as predicted_and_approved,
    round(100.0 * count(*) filter (where preserve_predicted and review_outcome = 'approved') / nullif(count(*) filter (where preserve_predicted), 0), 1) as accept_ready_pct
  from portfolio_audit where reuse_of is null;
revoke all on audit_review_stats from public, anon, authenticated;

-- Beta access (Jeremy 2026-12-26): asking for an audit only puts you on the waitlist; accepting the Preserve the audit
-- made puts your studio in the beta with full privileges. studio.beta_at is shared with the website's beta gate
-- (null = not in the beta); accepting is review -> ready.
alter table studio add column if not exists beta_at timestamptz;
create or replace function audit_preserve_accepted() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from portfolio_audit where preserve_copy = new.id) then
    update studio set beta_at = now() where id = new.studio_id and beta_at is null;
  end if;
  return null;
end $$;
drop trigger if exists beta_on_audit_accept on copy;
create trigger beta_on_audit_accept after update of status on copy for each row
  when (old.status = 'review' and new.status = 'ready') execute function audit_preserve_accepted();

-- A report with a Preserve waits for it: until it reaches review, or fails, or an hour has passed. The Preserve is in
-- the email only when it is ready to accept (in review, not held for our team).
drop function if exists portfolio_audit_outbox();
create or replace function portfolio_audit_outbox() returns table (id uuid, email text, secret text, portfolio text, counts jsonb, other_platform int,
  preserve_copy text, preserve_title text, preserve_url text, needs_account boolean, lost jsonb)
language sql stable security definer set search_path = public as $$
  select a.id, a.email, a.secret, a.portfolio, a.counts,
    (select count(*)::int from jsonb_array_elements(coalesce(a.result -> 'projects', '[]')) p
      where p ->> 'category' in ('intact', 'small_changes') and coalesce(p ->> 'platform', 'other') not in ('Squarespace', 'other')),
    case when c.status = 'review' and c.manual_review_at is null and a.review_outcome is distinct from 'no_preserve' then c.id end, c.title, c.source_url,
    not exists (select 1 from studio_member m where m.studio_id = c.studio_id),
    -- the redesigned and gone sites, listed at the bottom of the email
    (select coalesce(jsonb_agg(jsonb_build_object('client', p ->> 'client', 'url', p ->> 'liveUrl', 'category', p ->> 'category')), '[]')
      from jsonb_array_elements(coalesce(a.result -> 'projects', '[]')) p where p ->> 'category' in ('redesigned', 'gone'))
  from portfolio_audit a cross join audit_settings s left join copy c on c.id = a.preserve_copy
  where a.state = 'ready' and s.emails_from is not null and greatest(a.requested_at, a.approved_at, a.finished_at) >= s.emails_from
    and (c.id is null or c.status <> 'processing' or a.finished_at < now() - interval '1 hour')
  order by a.finished_at limit 20
$$;
-- The email carrying the Preserve is when the designer learns it's ready, so its 14 days to accept start then
-- (Jeremy 2026-12-26: "Once a user is aware that a Preserve is ready, they have 14 days to accept"): copy.ready_emailed_at.
create or replace function mark_portfolio_audit_sent(aid uuid) returns void language sql security definer set search_path = public as $$
  update copy c set ready_emailed_at = now() from portfolio_audit a
    where a.id = aid and a.state = 'ready' and c.id = a.preserve_copy and c.status = 'review' and c.manual_review_at is null
      and a.review_outcome is distinct from 'no_preserve';
  update portfolio_audit set state = 'sent', sent_at = now() where id = aid and state = 'ready';
$$;
revoke execute on function portfolio_audit_outbox(), mark_portfolio_audit_sent(uuid) from public, anon, authenticated;

grant execute on function request_portfolio_audit(text, text, text, jsonb), claim_portfolio_audit(text, int), approve_portfolio_audit(uuid), make_audit_preserve(uuid),
  review_portfolio_audit(uuid, text), audit_for_review(uuid), audit_review_outbox(), mark_audit_review_emailed(uuid),
  portfolio_audit_outbox(), mark_portfolio_audit_sent(uuid), portfolio_audit_report(text) to preserve_runner;
grant select, update on portfolio_audit, audit_settings to preserve_runner;

-- Wake the runner at once (schema-wake.sql), as a queued copy does. Skipped where schema-wake.sql isn't applied (a
-- test database). An audit held back by the daily total is taken the next time the runner is awake.
drop trigger if exists wake_on_portfolio_audit on portfolio_audit;
do $$ begin
  if to_regprocedure('wake_runner()') is not null then
    create trigger wake_on_portfolio_audit after insert or update of state on portfolio_audit for each row when (new.state = 'queued') execute function wake_runner();
  end if;
end $$;

-- The per-studio platform list (schema-platforms.sql, PR 663) adds its audit part whichever lands first.
do $$ begin if to_regprocedure('make_platform_views()') is not null then perform make_platform_views(); end if; end $$;
