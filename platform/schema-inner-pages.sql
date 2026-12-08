-- Chosen inner pages, review (2026-12-08, thread "Build capturing chosen inner pages"). An owner can leave out an inner
-- page that didn't come out right and accept the rest (Jeremy, 2026-12-07). The home page always stays. Left out is
-- only a mark while the Preserve is in review: it can be undone until Accept, and Accept (a later step) serves only the
-- pages still in. Safe to run more than once.
alter table copy_page add column if not exists left_out_at timestamptz;
alter table copy_page drop constraint if exists copy_page_home_stays;
alter table copy_page add constraint copy_page_home_stays check (path <> '' or left_out_at is null);

create or replace function set_page_left_out(cid text, pid text, left_out boolean) returns void language plpgsql security definer set search_path = public as $$
declare c copy;
begin
  select * into c from copy where id = cid and is_member(studio_id);
  if c.id is null then raise exception 'not-found'; end if;
  if c.status <> 'review' then raise exception 'not-in-review'; end if;
  update copy_page set left_out_at = case when left_out then coalesce(left_out_at, now()) end
    where copy_id = cid and page_id = pid and path <> '';
  if not found then raise exception 'not-found'; end if;
end $$;
revoke execute on function set_page_left_out(text, text, boolean) from public, anon;
grant execute on function set_page_left_out(text, text, boolean) to authenticated;

-- Refinement works page by page: each issue says which page it is on (its path, '' for the home page), and issues on a
-- page left out aren't sent and don't count. The runner leaves out a left-out page's capture too, so after a
-- refinement it is gone from the Preserve. Otherwise as schema-refined-review.sql.
create or replace function refine_copy(cid text) returns int language plpgsql security definer set search_path = public as $$
declare c copy; pins jsonb; last_round timestamptz; rounds int;
begin
  select * into c from copy where id = cid and is_member(studio_id);
  if c.id is null then raise exception 'not-found'; end if;
  if c.status <> 'review' then raise exception 'not-in-review'; end if;
  if c.manual_review_at is not null then raise exception 'with-our-team'; end if;
  select count(*) - 1, max(queued_at) into rounds, last_round from copy_job where copy_id = cid;
  if rounds >= 20 then raise exception 'refine-cap'; end if;
  if not exists (select 1 from copy_pin p left join copy_page g on g.copy_id = p.copy_id and g.page_id = p.page_id
      where p.copy_id = cid and p.resolved_at is null and g.left_out_at is null and (
        (p.kind = 'issue' and coalesce(p.meta->>'report', '') = '' and coalesce(p.meta->>'outcome', '') <> 'fixed'
          and (p.created_at > last_round or p.meta->>'round_result' in ('still-different', 'not-found')))
     or (p.kind = 'finding' and p.meta->>'verdict' = 'fix'))) then raise exception 'no-new-notes'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('block_id', p.block_id, 'x', p.x, 'y', p.y, 'layout', p.layout,
           'body', case when p.kind = 'finding' then p.body || coalesce(' — ' || nullif(p.meta->>'note', ''), '') else p.body end,
           'from', case when p.kind = 'finding' then 'quality-check:' || coalesce(p.meta->>'code', '') else 'person' end,
           'page', coalesce(g.path, ''), 'version', p.version, 'at', p.created_at) order by p.created_at), '[]')
    into pins from copy_pin p left join copy_page g on g.copy_id = p.copy_id and g.page_id = p.page_id
    where p.copy_id = cid and p.resolved_at is null and g.left_out_at is null and (
        (p.kind = 'issue' and coalesce(p.meta->>'report', '') = '' and coalesce(p.meta->>'outcome', '') <> 'fixed')
     or (p.kind = 'finding' and p.meta->>'verdict' = 'fix'));
  insert into copy_job (copy_id, attempt, url, user_context) values (cid, rounds + 2, c.source_url, pins);
  if rounds + 1 >= 20 then update copy set flagged_at = now() where id = cid; end if;
  update copy set status = 'processing', updated_at = now() where id = cid;
  return rounds + 1;
end $$;
grant execute on function refine_copy(text) to authenticated;
