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
  per_day int not null default 100,         -- audits run in 24 hours (about $0.50 each); more wait for the next day
  reuse_days int not null default 7,        -- a portfolio audited this recently is not audited again
  review_first boolean not null default true -- every report waits for Jeremy's approval before it is emailed
);
insert into audit_settings (only_row) values (true) on conflict do nothing;
-- Results emails go out only for reports approved (or finished) after this time; null keeps them off, and turning them
-- on never emails old reports.
alter table audit_settings add column if not exists emails_from timestamptz;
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
create or replace function portfolio_audit_report(s text) returns jsonb language sql stable security definer set search_path = public as $$
  select case when a.id is null then null else jsonb_build_object(
    'portfolio', a.portfolio, 'checked', coalesce(o.finished_at, a.finished_at), 'counts', a.counts, 'projects', a.result -> 'projects',
    'files', coalesce(a.reuse_of, a.id)) end
  from portfolio_audit a left join portfolio_audit o on o.id = a.reuse_of
  where a.secret = s and a.state = 'sent' and a.expires_at > now()
$$;
grant execute on function portfolio_audit_report(text) to anon, authenticated;

-- Jeremy's approval while review_first is on: the report goes out at the next minute check.
create or replace function approve_portfolio_audit(aid uuid) returns void language sql security definer set search_path = public as $$
  update portfolio_audit set state = 'ready', approved_at = now() where id = aid and state = 'review';
$$;
revoke execute on function approve_portfolio_audit(uuid) from public, anon, authenticated;

-- Reports ready to email (the host's minute check), and the mark once one has gone.
drop function if exists portfolio_audit_outbox();
create or replace function portfolio_audit_outbox() returns table (id uuid, email text, secret text, portfolio text, counts jsonb, other_platform int)
language sql stable security definer set search_path = public as $$
  select a.id, a.email, a.secret, a.portfolio, a.counts,
    (select count(*)::int from jsonb_array_elements(coalesce(a.result -> 'projects', '[]')) p
      where p ->> 'category' in ('intact', 'small_changes') and coalesce(p ->> 'platform', 'other') not in ('Squarespace', 'other'))
  from portfolio_audit a cross join audit_settings s
  where a.state = 'ready' and s.emails_from is not null and greatest(a.requested_at, a.approved_at, a.finished_at) >= s.emails_from
  order by a.finished_at limit 20
$$;
create or replace function mark_portfolio_audit_sent(aid uuid) returns void language sql security definer set search_path = public as $$
  update portfolio_audit set state = 'sent', sent_at = now() where id = aid and state = 'ready';
$$;
revoke execute on function portfolio_audit_outbox(), mark_portfolio_audit_sent(uuid) from public, anon, authenticated;

grant execute on function request_portfolio_audit(text, text, text, jsonb), claim_portfolio_audit(text, int), approve_portfolio_audit(uuid),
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
