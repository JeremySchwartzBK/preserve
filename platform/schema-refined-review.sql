-- Review after a refinement (Jeremy, 2026-12-03). The issues a refinement worked on are listed as "Appear fixed" or
-- "Do not appear fixed", and the person answers each one: "Issue is fixed" or "Issue is not fixed" (copy_pin
-- meta.outcome). An issue they call fixed is done: it no longer counts toward a refinement and isn't sent to one.
-- (A suspected issue called fixed also gets meta.verdict 'fixed', so it already drops out below.) Safe to run again.

-- Any issue called "not fixed" turns Refine Preserve into Request Manual Review: our team takes the Preserve on and
-- emails the person within 72 hours. Meanwhile it stays in review with Accept and Refine paused (copy.manual_review_at;
-- flagged_at marks it for us as at the refinement cap). We clear manual_review_at when we hand it back.
alter table copy add column if not exists manual_review_at timestamptz;
-- Who asked, and when the case was sent to the team (send_manual_review_case below).
alter table copy add column if not exists manual_review_by uuid;
alter table copy add column if not exists manual_review_logged_at timestamptz;
create or replace function refine_copy(cid text) returns int language plpgsql security definer set search_path = public as $$
declare c copy; pins jsonb; last_round timestamptz; rounds int;
begin
  select * into c from copy where id = cid and is_member(studio_id);
  if c.id is null then raise exception 'not-found'; end if;
  if c.status <> 'review' then raise exception 'not-in-review'; end if;
  if c.manual_review_at is not null then raise exception 'with-our-team'; end if;
  select count(*) - 1, max(queued_at) into rounds, last_round from copy_job where copy_id = cid;
  if rounds >= 20 then raise exception 'refine-cap'; end if;
  if not exists (select 1 from copy_pin where copy_id = cid and resolved_at is null and (
        (kind = 'issue' and coalesce(meta->>'report', '') = '' and coalesce(meta->>'outcome', '') <> 'fixed'
          and (created_at > last_round or meta->>'round_result' in ('still-different', 'not-found')))
     or (kind = 'finding' and meta->>'verdict' = 'fix'))) then raise exception 'no-new-notes'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('block_id', block_id, 'x', x, 'y', y, 'layout', layout,
           'body', case when kind = 'finding' then body || coalesce(' — ' || nullif(meta->>'note', ''), '') else body end,
           'from', case when kind = 'finding' then 'quality-check:' || coalesce(meta->>'code', '') else 'person' end,
           'version', version, 'at', created_at) order by created_at), '[]')
    into pins from copy_pin where copy_id = cid and resolved_at is null and (
        (kind = 'issue' and coalesce(meta->>'report', '') = '' and coalesce(meta->>'outcome', '') <> 'fixed')
     or (kind = 'finding' and meta->>'verdict' = 'fix'));
  insert into copy_job (copy_id, attempt, url, user_context) values (cid, rounds + 2, c.source_url, pins);
  if rounds + 1 >= 20 then update copy set flagged_at = now() where id = cid; end if;
  update copy set status = 'processing', updated_at = now() where id = cid;
  return rounds + 1;
end $$;
grant execute on function refine_copy(text) to authenticated;

-- The team hears at once (Jeremy, 2026-12-03: "send an email and log it as a case in an Airtable base"): the case goes
-- to the Airtable automation "Manual review requested" (base "Preserve Manual Reviews"), which logs it in Cases and
-- emails the team. Its webhook address lives in Supabase Vault as 'manual_review_hook'; without it nothing is sent.
-- Sent with pg_net after the request commits, never waiting for an answer; manual_review_logged_at records the send.
-- The field names match the automation's captured sample: change both together.
create or replace function send_manual_review_case(cid text) returns void language plpgsql security definer set search_path = public as $$
declare hook text; c copy; body jsonb;
begin
  select decrypted_secret into hook from vault.decrypted_secrets where name = 'manual_review_hook';
  if hook is null then return; end if;
  select * into c from copy where id = cid;
  body := jsonb_build_object(
    'preserve', coalesce(c.title, c.source_url), 'preserve_id', c.id, 'site', c.source_url,
    'requested_by', coalesce((select email from auth.users where id = c.manual_review_by), ''),
    'requested_at', to_char(c.manual_review_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
    'due_at', to_char((c.manual_review_at + interval '72 hours') at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
    'rounds', (select greatest(count(*) - 1, 0) from copy_job where copy_id = cid),
    'issues', coalesce((select string_agg('- ' || case when p.kind = 'issue' then 'Their pin: ' else 'Our check: ' end || p.body
          || coalesce(' (' || case p.layout when 'mobile' then 'phone' else p.layout end || ')', ''), E'\n' order by p.kind desc, p.created_at)
        from copy_pin p where p.copy_id = cid and p.meta->>'outcome' = 'not-fixed' and (p.resolved_at is null or p.kind = 'finding')), '(none listed)'),
    'app_link', 'https://app.preserve.studio/#/copy/' || c.id);
  perform net.http_post(url := hook, body := body, headers := '{"Content-Type": "application/json"}'::jsonb, timeout_milliseconds := 5000);
  update copy set manual_review_logged_at = now() where id = cid;
end $$;
revoke execute on function send_manual_review_case(text) from public, anon, authenticated;

create or replace function request_manual_review(cid text) returns void language plpgsql security definer set search_path = public as $$
declare c copy;
begin
  select * into c from copy where id = cid and is_member(studio_id) for update;
  if c.id is null then raise exception 'not-found'; end if;
  if c.status <> 'review' then raise exception 'not-in-review'; end if;
  if c.manual_review_at is not null then return; end if;
  -- Last round's suspected issues are closed rows by now, so a closed finding counts too.
  if not exists (select 1 from copy_pin where copy_id = cid and meta->>'outcome' = 'not-fixed' and (resolved_at is null or kind = 'finding'))
    then raise exception 'nothing-not-fixed'; end if;
  update copy set manual_review_at = now(), manual_review_by = auth.uid(), flagged_at = coalesce(flagged_at, now()), updated_at = now() where id = cid;
  perform send_manual_review_case(cid);
end $$;
revoke execute on function request_manual_review(text) from public, anon;
grant execute on function request_manual_review(text) to authenticated;

-- Accept waits while our team has it (otherwise as in schema-guards.sql).
create or replace function approve_copy(cid text, ver int) returns void language plpgsql security definer set search_path = public as $$
declare c copy; room boolean;
begin
  select * into c from copy where id = cid and is_member(studio_id);
  if c.id is null then raise exception 'not-found'; end if;
  -- Lock the studio's row so two accepts at once can't both take the last live spot.
  perform 1 from studio where id = c.studio_id for update;
  select * into c from copy where id = cid for update;
  if c.status <> 'review' then raise exception 'not-ready'; end if;
  if c.manual_review_at is not null then raise exception 'with-our-team'; end if;
  if not exists (select 1 from copy_version where copy_id = cid and version = ver) then raise exception 'no-such-version'; end if;
  room := live_copy_count(c.studio_id) < (select copy_limit from studio where id = c.studio_id);
  update copy_version set approved_at = now() where copy_id = cid and version = ver;
  update copy_pin set resolved_at = now() where copy_id = cid and resolved_at is null
    and ((kind = 'issue' and coalesce(meta->>'report', '') = '') or kind = 'finding');
  update copy set status = case when room then 'ready' else 'archived' end, live_version = ver, updated_at = now() where id = cid;
end $$;
