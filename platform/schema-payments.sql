-- Paying for Preserves (Jeremy, 2026-12-15 and 2026-12-26; plan: https://claude.ai/artifact/Ey61Pzb3bks5o9hP2tqc61).
-- Pay once, at Accept, through Stripe's own checkout page (platform/host/src/payments.js talks to Stripe; this file
-- keeps the money's record and decides what a payment buys).
--
--   - Prices live in payment_settings, one row, so a price change is one update and no deploy: the home page, each
--     extra page, the launch special (extra pages free on a studio's first paid Preserve) and any packs of Preserves.
--   - Nothing changes until payment_settings.paying_from is set: until then Accept stays free, as it is today. Studios
--     on the team-set Unlimited plan never pay.
--   - Accept with Preserves left from a pack and no extra pages: one comes off the balance, no trip to Stripe.
--     Otherwise approve_copy says 'payment-needed' and the app asks the host for a checkout (checkout_open); Stripe's
--     notice that it was paid (checkout_paid) accepts the Preserve, or adds the pack to the balance.
--   - Unaccept, for unaccept_hours after Accept (24, decided 2026-12-15): paid on its own, the money comes back; paid
--     from a pack, that Preserve goes back on the balance and its extra pages are refunded. Packs themselves are never
--     refunded. The Preserve goes offline (paused) and leaves the Dashboard; its files are kept.
--   - Steps for the funnel (schema-tracking.sql's log_event, when it's there): first_payment, payment, unaccept, and
--     acquired once a studio's first payment is past its Unaccept window (payments_sweep, from the host's minute check).
-- Safe to run again.

create table if not exists payment_settings (
  id                boolean primary key default true check (id),
  paying_from       timestamptz,                              -- null: Accept is free (as before payments)
  home_cents        int not null default 3500 check (home_cents >= 0),   -- $35 (Jeremy, 2026-12-29)
  page_cents        int not null default 500 check (page_cents >= 0),
  first_pages_free  boolean not null default true,            -- the launch special: on at launch (Jeremy, 2026-12-26)
  -- Packs (Jeremy, 2026-12-29): 1 for $35, 5 for $150, 10 for $250. Extra pages are $5 and never discounted.
  packs             jsonb not null default '[{"preserves": 5, "cents": 15000}, {"preserves": 10, "cents": 25000}]',
  unaccept_hours    int not null default 24 check (unaccept_hours between 0 and 720),
  currency          text not null default 'usd'
);
insert into payment_settings (id) values (true) on conflict (id) do nothing;
alter table payment_settings enable row level security;

alter table studio add column if not exists preserves_left int not null default 0;
alter table studio drop constraint if exists studio_preserves_left_ok;
alter table studio add constraint studio_preserves_left_ok check (preserves_left >= 0);
-- Free Preserves we give (private beta): unlike a pack's, these cover a Preserve's extra pages too (Jeremy, 2026-12-26).
alter table studio add column if not exists gift_preserves_left int not null default 0;
alter table studio drop constraint if exists studio_gift_preserves_left_ok;
alter table studio add constraint studio_gift_preserves_left_ok check (gift_preserves_left >= 0);

create table if not exists purchase (
  id              uuid primary key default gen_random_uuid(),
  studio_id       uuid not null references studio (id) on delete cascade,
  person_id       uuid references person (id) on delete set null,
  copy_id         text references copy (id) on delete set null,   -- the Preserve this payment accepts, if any
  version         int,
  preserves       int not null default 0 check (preserves >= 0),  -- a pack's size (its first goes to copy_id, if any)
  from_balance    boolean not null default false,                 -- the home page came off the balance (pages only)
  pages           int not null default 0 check (pages >= 0),      -- extra pages charged
  pages_free      int not null default 0 check (pages_free >= 0), -- extra pages free with the launch special
  cents           int not null check (cents >= 0),                -- before tax
  pages_cents     int not null default 0,                         -- the extra pages' share of cents
  total_cents     int,                                            -- with tax, from Stripe
  state           text not null default 'open' check (state in ('open', 'paid', 'expired')),
  stripe_session  text unique,
  stripe_payment  text,
  created_at      timestamptz not null default now(),
  paid_at         timestamptz,
  settled_at      timestamptz,                                    -- its Unaccept window has passed
  refund_cents    int,                                            -- asked for at Unaccept
  refunded_at     timestamptz                                     -- Stripe says it went back
);
create index if not exists purchase_studio on purchase (studio_id, created_at desc);
alter table purchase enable row level security;
drop policy if exists purchase_read on purchase;
create policy purchase_read on purchase for select using (is_member(studio_id));
grant select on purchase to authenticated;

alter table copy add column if not exists accepted_at timestamptz;
alter table copy add column if not exists paid_with text;
alter table copy drop constraint if exists copy_paid_with_ok;
alter table copy add constraint copy_paid_with_ok check (paid_with in ('card', 'balance', 'gift', 'unlimited', 'free', 'claim'));  -- 'claim': schema-gifts.sql
alter table copy add column if not exists purchase_id uuid references purchase (id) on delete set null;
alter table copy add column if not exists unaccepted_at timestamptz;

create or replace function paying() returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select paying_from <= now() from payment_settings), false);
$$;

-- Once Accept is paid for, starting a Preserve is open to all (the 20-a-day guard and the three-ready-unpaid question
-- still apply); before that, the plan's copy limit holds as it always has (replaces schema-actions.sql's).
create or replace function check_limit(s uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if paying() then return; end if;
  if studio_copy_count(s) >= (select copy_limit from studio where id = s) then
    raise exception 'plan-limit' using hint = 'Your plan''s copies are all in use. Upgrade or archive one.';
  end if;
end $$;
revoke execute on function check_limit(uuid) from public, anon, authenticated;

-- Extra pages a Preserve brings to Accept: the chosen pages beyond the home page that weren't left out.
create or replace function extra_pages(cid text) returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from copy_page where copy_id = cid and path <> '' and left_out_at is null;
$$;

-- Has this studio paid for a Preserve before (for the launch special)?
create or replace function has_paid_before(s uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from copy where studio_id = s and paid_with in ('card', 'balance') and unaccepted_at is null);
$$;

-- What Accept costs, for the app's button and summary (and the host's checkout). Prices are in cents.
create or replace function accept_quote(cid text) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare c copy; s studio; p payment_settings; pages int; free int;
begin
  select * into c from copy where id = cid and is_member(studio_id);
  if c.id is null then raise exception 'not-found'; end if;
  select * into s from studio where id = c.studio_id;
  select * into p from payment_settings;
  pages := extra_pages(cid);
  free := case when p.first_pages_free and not has_paid_before(s.id) then pages else 0 end;
  return jsonb_build_object(
    'pay', paying() and s.plan <> 'unlimited',
    'left', s.preserves_left, 'gifts', s.gift_preserves_left,
    'home_cents', p.home_cents, 'page_cents', p.page_cents,
    'pages', pages, 'pages_free', free,
    'pages_cents', (pages - free) * p.page_cents,
    'total_cents', case when s.gift_preserves_left > 0 then 0
      else case when s.preserves_left > 0 then 0 else p.home_cents end + (pages - free) * p.page_cents end,
    'packs', p.packs, 'currency', p.currency);
end $$;
grant execute on function accept_quote(text) to authenticated;

-- The price list for "Buy Preserves" and the pricing page.
create or replace function price_list() returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('pay', paying(), 'home_cents', home_cents, 'page_cents', page_cents,
    'first_pages_free', first_pages_free, 'packs', packs, 'currency', currency, 'unaccept_hours', unaccept_hours)
  from payment_settings;
$$;
grant execute on function price_list() to anon, authenticated;

-- Accepting, once it's allowed: the one place a Preserve is approved, whoever paid. Not callable by the app.
create or replace function accept_now(cid text, ver int, how text, pid uuid) returns void language plpgsql security definer set search_path = public as $$
declare c copy; room boolean;
begin
  select * into c from copy where id = cid for update;
  if c.status <> 'review' then raise exception 'not-ready'; end if;
  if not exists (select 1 from copy_version where copy_id = cid and version = ver) then raise exception 'no-such-version'; end if;
  -- A paid Preserve is hosted for good, so it always goes Live; before payments, the plan's live limit still decides.
  room := how in ('card', 'balance', 'gift') or live_copy_count(c.studio_id) < (select copy_limit from studio where id = c.studio_id);
  update copy_version set approved_at = now() where copy_id = cid and version = ver;
  update copy_pin set resolved_at = now() where copy_id = cid and resolved_at is null
    and ((kind = 'issue' and coalesce(meta->>'report', '') = '') or kind = 'finding');
  update copy set status = case when room then 'ready' else 'archived' end, live_version = ver, updated_at = now(),
    accepted_at = now(), paid_with = how, purchase_id = pid, hosted_until = hosted_until_from(now()) where id = cid;
end $$;
revoke execute on function accept_now(text, int, text, uuid) from public, anon, authenticated;

-- The app's Accept (replaces schema-refined-review.sql's). Free before payments start and for Unlimited studios; from
-- a pack's balance when there are no extra pages to pay for; otherwise 'payment-needed', and the app opens checkout.
create or replace function approve_copy(cid text, ver int) returns void language plpgsql security definer set search_path = public as $$
declare c copy; s studio; q jsonb;
begin
  select * into c from copy where id = cid and is_member(studio_id);
  if c.id is null then raise exception 'not-found'; end if;
  -- Lock the studio's row so two accepts at once can't both take the last live spot, or the last Preserve left.
  select * into s from studio where id = c.studio_id for update;
  select * into c from copy where id = cid for update;
  if c.status <> 'review' then raise exception 'not-ready'; end if;
  if c.manual_review_at is not null then raise exception 'with-our-team'; end if;
  if not offer_open(cid) then raise exception 'offer-ended'; end if;   -- 14 days to accept, below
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

-- Funnel steps, when schema-tracking.sql is loaded (it may arrive after this file).
create or replace function pay_event(step text, s uuid, cid text, cents int) returns void language plpgsql security definer set search_path = public as $$
begin
  if to_regprocedure('log_event(text, uuid, text, jsonb)') is null then return; end if;
  execute 'select log_event($1, $2, $3, $4)' using step, s, cid, jsonb_build_object('cents', cents);
exception when others then null;   -- a missing step never stops a payment
end $$;
revoke execute on function pay_event(text, uuid, text, int) from public, anon, authenticated;

-- Opening a checkout, for the host (service key) on behalf of a signed-in person. cid: the Preserve being accepted, or
-- null to buy a pack ahead of time. pack: 0 for one Preserve, else a pack size from payment_settings.packs. Answers
-- what the host puts on Stripe's page: the purchase id, the lines, and the studio's Stripe customer and email.
create or replace function checkout_open(who uuid, cid text, ver int, pack int) returns jsonb language plpgsql security definer set search_path = public as $$
declare c copy; s studio; p payment_settings; sid uuid; pages int; free int; pk jsonb; use_left boolean; lines jsonb := '[]'; cents int := 0; pid uuid; email text;
begin
  select studio_id into sid from studio_member where person_id = who limit 1;
  if sid is null then raise exception 'not-found'; end if;
  if not paying() then raise exception 'not-paying'; end if;
  select * into s from studio where id = sid for update;
  if s.plan = 'unlimited' then raise exception 'unlimited'; end if;
  if cid is not null and not offer_open(cid) then raise exception 'offer-ended'; end if;   -- 14 days to accept, below
  if cid is not null and s.gift_preserves_left > 0 then raise exception 'nothing-to-pay'; end if;
  select * into p from payment_settings;
  if coalesce(pack, 0) > 0 then
    select x into pk from jsonb_array_elements(p.packs) x where (x->>'preserves')::int = pack;
    if pk is null then raise exception 'bad-pack'; end if;
    lines := lines || jsonb_build_array(jsonb_build_object('name', pack || ' Preserves', 'cents', (pk->>'cents')::int, 'qty', 1));
    cents := (pk->>'cents')::int;
  end if;
  if cid is not null then
    select * into c from copy where id = cid and studio_id = sid for update;
    if c.id is null then raise exception 'not-found'; end if;
    if c.status <> 'review' then raise exception 'not-ready'; end if;
    if c.manual_review_at is not null then raise exception 'with-our-team'; end if;
    if not exists (select 1 from copy_version where copy_id = cid and version = ver) then raise exception 'no-such-version'; end if;
    pages := extra_pages(cid);
    free := case when p.first_pages_free and not has_paid_before(sid) then pages else 0 end;
    use_left := coalesce(pack, 0) = 0 and s.preserves_left > 0;
    if coalesce(pack, 0) = 0 and not use_left then
      lines := lines || jsonb_build_array(jsonb_build_object('name', 'Preserve: ' || coalesce(nullif(c.title, ''), c.source_url), 'cents', p.home_cents, 'qty', 1));
      cents := cents + p.home_cents;
    end if;
    if pages - free > 0 then
      lines := lines || jsonb_build_array(jsonb_build_object('name', 'Extra page', 'cents', p.page_cents, 'qty', pages - free));
      cents := cents + (pages - free) * p.page_cents;
    end if;
    if cents = 0 then raise exception 'nothing-to-pay'; end if;   -- the app's plain Accept covers it
    -- Keep the Preserve from the balance for this checkout; it goes back if the checkout lapses.
    if use_left then update studio set preserves_left = preserves_left - 1 where id = sid; end if;
  elsif coalesce(pack, 0) = 0 then
    lines := jsonb_build_array(jsonb_build_object('name', 'One Preserve', 'cents', p.home_cents, 'qty', 1));
    cents := p.home_cents;
  end if;
  insert into purchase (studio_id, person_id, copy_id, version, preserves, from_balance, pages, pages_free, cents, pages_cents)
    values (sid, who, cid, case when cid is not null then ver end,
      case when coalesce(pack, 0) > 0 then pack when cid is null then 1 else 0 end,
      coalesce(use_left, false), coalesce(pages - free, 0), coalesce(free, 0), cents, coalesce((pages - free) * p.page_cents, 0))
    returning id into pid;
  select coalesce(pe.email, s.pending_email) into email from person pe where pe.id = who;
  return jsonb_build_object('purchase', pid, 'lines', lines, 'cents', cents, 'currency', p.currency,
    'customer', s.stripe_customer_id, 'email', email, 'studio', sid, 'copy', cid);
end $$;
revoke execute on function checkout_open(uuid, text, int, int) from public, anon, authenticated;

create or replace function checkout_session(pid uuid, session text, customer text) returns void language plpgsql security definer set search_path = public as $$
begin
  update purchase set stripe_session = session where id = pid and state = 'open';
  if customer is not null then
    update studio set stripe_customer_id = customer where id = (select studio_id from purchase where id = pid) and stripe_customer_id is null;
  end if;
end $$;
revoke execute on function checkout_session(uuid, text, text) from public, anon, authenticated;

-- Stripe says a checkout was paid. Safe to hear twice. Accepts the Preserve (or, if it was accepted or changed in the
-- meantime, keeps what was paid for on the balance, so nothing paid for is lost) and adds any pack to the balance.
create or replace function checkout_paid(session text, payment text, total int) returns jsonb language plpgsql security definer set search_path = public as $$
declare u purchase; first boolean; got text := 'balance';
begin
  select * into u from purchase where stripe_session = session for update;
  if u.id is null then raise exception 'not-found'; end if;
  if u.state = 'paid' then return jsonb_build_object('purchase', u.id, 'copy', u.copy_id, 'again', true); end if;
  perform 1 from studio where id = u.studio_id for update;
  first := not exists (select 1 from purchase where studio_id = u.studio_id and state = 'paid');
  update purchase set state = 'paid', paid_at = now(), stripe_payment = payment, total_cents = total where id = u.id;
  if u.state = 'expired' and u.from_balance then
    -- Lapsed first (its balance Preserve went back), then paid after all: take it again, or let the payment cover it.
    update studio set preserves_left = greatest(preserves_left - 1, 0) where id = u.studio_id;
  end if;
  if u.copy_id is not null then
    begin
      perform accept_now(u.copy_id, u.version, case when u.from_balance or u.preserves > 0 then 'balance' else 'card' end, u.id);
      got := 'accepted';
      if u.preserves > 1 then update studio set preserves_left = preserves_left + u.preserves - 1 where id = u.studio_id; end if;
    exception when others then
      update studio set preserves_left = preserves_left + greatest(u.preserves, 1) where id = u.studio_id;
    end;
  else
    update studio set preserves_left = preserves_left + u.preserves where id = u.studio_id;
  end if;
  perform pay_event(case when first then 'first_payment' else 'payment' end, u.studio_id, u.copy_id, coalesce(total, u.cents));
  return jsonb_build_object('purchase', u.id, 'copy', u.copy_id, 'got', got);
end $$;
revoke execute on function checkout_paid(text, text, int) from public, anon, authenticated;

-- Stripe says a checkout lapsed unpaid (it lasts 24 hours, or they left): a Preserve kept from the balance goes back.
create or replace function checkout_expired(session text) returns void language plpgsql security definer set search_path = public as $$
declare u purchase;
begin
  select * into u from purchase where stripe_session = session for update;
  if u.id is null or u.state <> 'open' then return; end if;
  update purchase set state = 'expired' where id = u.id;
  if u.from_balance then update studio set preserves_left = preserves_left + 1 where id = u.studio_id; end if;
end $$;
revoke execute on function checkout_expired(text) from public, anon, authenticated;

-- Unaccept, for the host on behalf of a signed-in person. Takes the Preserve offline and off the Dashboard (files kept),
-- gives back a balance Preserve, and answers what to refund on the card (0 for none) and the payment to refund it from.
create or replace function unaccept_copy(who uuid, cid text) returns jsonb language plpgsql security definer set search_path = public as $$
declare c copy; u purchase; hours int; back int := 0; refund int := 0;
begin
  select * into c from copy where id = cid and studio_id in (select studio_id from studio_member where person_id = who) for update;
  if c.id is null then raise exception 'not-found'; end if;
  select unaccept_hours into hours from payment_settings;
  if c.unaccepted_at is not null then raise exception 'already-unaccepted'; end if;
  if coalesce(c.paid_with, '') not in ('card', 'balance') or c.accepted_at is null then raise exception 'not-paid'; end if;
  if c.accepted_at < now() - make_interval(hours => hours) then raise exception 'too-late'; end if;
  perform 1 from studio where id = c.studio_id for update;
  if c.purchase_id is not null then select * into u from purchase where id = c.purchase_id for update; end if;
  if c.paid_with = 'balance' then
    back := 1;
    refund := coalesce(u.pages_cents, 0);          -- only its extra pages; a pack is never refunded
  else
    refund := coalesce(u.cents, 0);
  end if;
  -- With tax, the refund carries the same share of it as of the price.
  if refund > 0 and u.total_cents is not null and u.cents > 0 then refund := round(refund::numeric * u.total_cents / u.cents); end if;
  update studio set preserves_left = preserves_left + back where id = c.studio_id;
  update copy set status = 'paused', unaccepted_at = now(), updated_at = now() where id = cid;
  if u.id is not null and refund > 0 then update purchase set refund_cents = refund where id = u.id; end if;
  perform pay_event('unaccept', c.studio_id, cid, refund);
  return jsonb_build_object('refund_cents', refund, 'payment', u.stripe_payment, 'purchase', u.id, 'back', back);
end $$;
revoke execute on function unaccept_copy(uuid, text) from public, anon, authenticated;

-- Stripe says money went back (charge.refunded).
create or replace function refund_seen(payment text) returns void language sql security definer set search_path = public as $$
  update purchase set refunded_at = coalesce(refunded_at, now()) where stripe_payment = payment;
$$;
revoke execute on function refund_seen(text) from public, anon, authenticated;

-- Once a minute (host): payments past their Unaccept window are settled; a studio's first one that still stands (what
-- it paid for wasn't unaccepted; a pack bought ahead always stands) makes the studio Acquired.
alter table studio add column if not exists acquired_at timestamptz;
create or replace function payments_sweep() returns int language plpgsql security definer set search_path = public as $$
declare r record; n int := 0; hours int;
begin
  select unaccept_hours into hours from payment_settings;
  for r in select u.* from purchase u where u.state = 'paid' and u.settled_at is null and u.paid_at < now() - make_interval(hours => hours)
             order by u.paid_at for update skip locked loop
    update purchase set settled_at = now() where id = r.id;
    if not exists (select 1 from copy where purchase_id = r.id and unaccepted_at is not null) then
      update studio set acquired_at = now() where id = r.studio_id and acquired_at is null;
      if found then perform pay_event('acquired', r.studio_id, r.copy_id, coalesce(r.total_cents, r.cents)); end if;
    end if;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke execute on function payments_sweep() from public, anon, authenticated;

-- An unaccepted Preserve stays paused for good: the owner can't make it Live again from the app.
create or replace function set_copy_status(cid text, new_status text) returns void language plpgsql security definer set search_path = public as $$
declare c copy;
begin
  select * into c from copy where id = cid and is_member(studio_id);
  if c.id is null then raise exception 'not-found'; end if;
  if c.unaccepted_at is not null then raise exception 'not-found'; end if;
  perform 1 from studio where id = c.studio_id for update;
  if new_status not in ('archived', 'ready', 'paused') then raise exception 'bad-status'; end if;
  if c.status in ('processing', 'failed', 'review') then raise exception 'not-allowed'; end if;
  if new_status = 'ready' then
    if c.live_version is null then raise exception 'never-approved'; end if;
    if c.status = 'archived' and not paying() and coalesce(c.paid_with, '') not in ('card', 'balance', 'gift', 'claim') and live_copy_count(c.studio_id) >= (select copy_limit from studio where id = c.studio_id) then
      raise exception 'plan-limit' using hint = 'Your plan''s live Preserves are all in use. Upgrade or archive one.';
    end if;
  end if;
  update copy set status = new_status, updated_at = now() where id = cid;
end $$;

-- The host (platform/host/src/payments.js) connects as the runner's role.
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'preserve_runner') then
    grant execute on function checkout_open(uuid, text, int, int), checkout_session(uuid, text, text), checkout_paid(text, text, int),
      checkout_expired(text), unaccept_copy(uuid, text), refund_seen(text), payments_sweep() to preserve_runner;
  end if;
end $$;

-- Gifts of free Preserves (private beta, make-goods), extra pages included. Run by the team in the SQL editor:
--   select grant_preserves('<studio id>', 2, 'private beta');
create table if not exists preserve_grant (
  id bigint generated always as identity primary key,
  studio_id uuid not null references studio(id) on delete cascade,
  preserves int not null check (preserves <> 0),
  why text not null,
  created_at timestamptz not null default now()
);
alter table preserve_grant enable row level security;

create or replace function grant_preserves(sid uuid, n int, why text) returns int
language plpgsql security definer set search_path = public as $$
declare left_now int;
begin
  if n = 0 or coalesce(trim(why), '') = '' then raise exception 'bad-grant'; end if;
  update studio set gift_preserves_left = gift_preserves_left + n where id = sid returning gift_preserves_left into left_now;
  if left_now is null then raise exception 'not-found'; end if;
  insert into preserve_grant (studio_id, preserves, why) values (sid, n, why);
  return left_now;
end $$;
revoke all on function grant_preserves(uuid, int, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- 14 days to accept (Jeremy, 2026-12-26): once someone is told a Preserve is ready, they have 14 days to accept it.
-- The clock starts when the email saying so is sent: the ready email (copy.ready_emailed_at, set only once the send
-- is accepted, for every Preserve one email covers) or, after a refinement, that round's email (copy_job.emailed_at).
-- The later of the two counts, so a refinement starts the 14 days again. A Preserve no email has told anyone about
-- has no deadline yet. After the deadline, Accept and checkout say 'offer-ended'; the files stay (six months, Dec 19).
-- Gift and collaborator claims (schema-gifts.sql) never pass through Accept, so claim links keep their six months.
--
-- Off until deadlines_from is set (the go-live). Emails sent before then count from that moment, so Preserves already
-- waiting get their full 14 days. Off switch: update payment_settings set deadlines_from = null; then
-- select refresh_accept_by();

alter table payment_settings add column if not exists accept_days int default 14 check (accept_days between 1 and 365);
alter table payment_settings add column if not exists deadlines_from timestamptz;
alter table copy add column if not exists accept_by timestamptz;   -- kept by the triggers below; the app reads it

-- The deadline for one Preserve. sent: an email about to go out (the ready email passes now(), then stores that same
-- time in ready_emailed_at), so the date it prints is the date the app will show.
create or replace function accept_by(cid text, sent timestamptz default null) returns timestamptz
language sql stable security definer set search_path = public as $$
  select case when p.deadlines_from is null or p.accept_days is null or t.at is null then null
              else greatest(t.at, p.deadlines_from) + make_interval(days => p.accept_days) end
  from payment_settings p,
       (select greatest(sent, c.ready_emailed_at,
                        (select max(j.emailed_at) from copy_job j where j.copy_id = c.id)) at
          from copy c where c.id = cid) t;
$$;
revoke execute on function accept_by(text, timestamptz) from public, anon, authenticated;

create or replace function copy_accept_by_set() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.accept_by := accept_by(new.id, new.ready_emailed_at);
  return new;
end $$;
drop trigger if exists copy_accept_by on copy;
create trigger copy_accept_by before update of ready_emailed_at on copy for each row
  when (new.ready_emailed_at is distinct from old.ready_emailed_at) execute function copy_accept_by_set();

create or replace function job_accept_by_set() returns trigger language plpgsql security definer set search_path = public as $$
begin
  update copy set accept_by = accept_by(new.copy_id, new.emailed_at) where id = new.copy_id;
  return null;
end $$;
drop trigger if exists job_accept_by on copy_job;
create trigger job_accept_by after update of emailed_at on copy_job for each row
  when (new.emailed_at is not null and new.emailed_at is distinct from old.emailed_at) execute function job_accept_by_set();

-- After turning deadlines on or off, or changing accept_days: work every waiting Preserve's deadline out again.
create or replace function refresh_accept_by() returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update copy set accept_by = accept_by(id) where status = 'review' and accept_by is distinct from accept_by(id);
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function refresh_accept_by() from public, anon, authenticated;

create or replace function offer_open(cid text) returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select accept_by from copy where id = cid) > now(), true);
$$;
revoke execute on function offer_open(text) from public, anon, authenticated;

do $$ begin
  if exists (select 1 from pg_roles where rolname = 'preserve_runner') then
    grant execute on function accept_by(text, timestamptz), offer_open(text) to preserve_runner;
  end if;
end $$;

-- ---------------------------------------------------------------------------------------------------------------
-- Three years, not forever (Jeremy, 2026-12-29): an accepted Preserve is kept online for three years from Accept,
-- ending on the 1st of the month after, so Preserves accepted in one month all end together (accepted Jan 14 or
-- Jan 25 2027: both run to Feb 1 2030). No automatic renewal; renewing is $25 for three more years, all pages included
-- (renewal not built yet: nothing ends before 2030). Free and gifted Preserves get three years too.
alter table payment_settings add column if not exists term_months int not null default 36 check (term_months between 1 and 240);
alter table payment_settings add column if not exists renew_cents int not null default 2500 check (renew_cents >= 0);
alter table copy add column if not exists hosted_until timestamptz;

create or replace function hosted_until_from(t timestamptz) returns timestamptz language sql stable set search_path = public as $$
  select (date_trunc('month', t at time zone 'UTC') + interval '1 month' + make_interval(months => p.term_months)) at time zone 'UTC'
  from payment_settings p;
$$;
