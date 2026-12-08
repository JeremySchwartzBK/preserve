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
