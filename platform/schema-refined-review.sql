-- Review after a refinement (Jeremy, 2026-12-03). The issues a refinement worked on are listed as "Appear fixed" or
-- "Do not appear fixed", and the person answers each one: "Issue is fixed" or "Issue is not fixed" (copy_pin
-- meta.outcome). An issue they call fixed is done: it no longer counts toward a refinement and isn't sent to one.
-- (A suspected issue called fixed also gets meta.verdict 'fixed', so it already drops out below.) Safe to run again.
create or replace function refine_copy(cid text) returns int language plpgsql security definer set search_path = public as $$
declare c copy; pins jsonb; last_round timestamptz; rounds int;
begin
  select * into c from copy where id = cid and is_member(studio_id);
  if c.id is null then raise exception 'not-found'; end if;
  if c.status <> 'review' then raise exception 'not-in-review'; end if;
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
