-- Whether visitors' Tour & Talent panel starts open, one switch per way of viewing a Preserve (Jeremy, 2026-12-05):
-- the full-page link (link), the Desktop embed (desktop) and the Phone embed (phone). On a phone it always starts
-- closed, whatever the switches say. Default closed (changed the same day: open felt too prominent; the button says
-- "Take the design tour" instead): only views switched on are stored, as true, so null means closed everywhere. The runner passes
-- it to the viewer with the Tour (tour:<id>.start) and platform/tour/tour.js opens the panel. Changeable after accept,
-- like the Tour itself. Safe to run more than once.
alter table copy add column if not exists tour_start jsonb;
alter table copy drop constraint if exists copy_tour_start_check;
alter table copy add constraint copy_tour_start_check check (tour_start is null or jsonb_typeof(tour_start) = 'object');

create or replace function set_tour_start(cid text, start jsonb) returns void language plpgsql security definer set search_path = public as $$
declare c copy; s jsonb;
begin
  select * into c from copy where id = cid and is_member(studio_id);
  if c.id is null then raise exception 'not-found'; end if;
  -- Keep only the known views switched on.
  select jsonb_object_agg(k, true) into s from jsonb_each(coalesce(start, '{}'::jsonb)) e(k, v)
    where k in ('link', 'desktop', 'phone') and v = 'true'::jsonb;
  update copy set tour_start = s where id = cid;
end $$;
revoke execute on function set_tour_start(text, jsonb) from public, anon;
grant execute on function set_tour_start(text, jsonb) to authenticated;
