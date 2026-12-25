-- The one-time prompt before Accept (Jeremy, 2026-12-25): a studio with no brand or no Tour CTA applied is told, just
-- before the "can't be changed" card, that it can add them. Once it picks "Skip for now" the prompt stops for good
-- ("Stop after skip"). This table only remembers that skip. Nothing here reaches visitors.
-- Safe to run more than once. Undo: drop table studio_prompt cascade; drop function skip_accept_prompt.
create table if not exists studio_prompt (
  studio_id          uuid primary key references studio (id) on delete cascade,
  accept_skipped_at  timestamptz,
  skipped_by         uuid references person (id) on delete set null
);
alter table studio_prompt enable row level security;
drop policy if exists studio_prompt_read on studio_prompt;
create policy studio_prompt_read on studio_prompt for select using (is_member(studio_id));
revoke insert, update, delete on studio_prompt from anon, authenticated;

create or replace function skip_accept_prompt() returns void language plpgsql security definer set search_path = public as $$
declare s uuid := my_studio();
begin
  if s is null then raise exception 'not-found'; end if;
  insert into studio_prompt (studio_id, accept_skipped_at, skipped_by) values (s, now(), auth.uid())
  on conflict (studio_id) do update set accept_skipped_at = coalesce(studio_prompt.accept_skipped_at, now()),
    skipped_by = coalesce(studio_prompt.skipped_by, auth.uid());
end $$;
revoke execute on function skip_accept_prompt() from public, anon;
grant execute on function skip_accept_prompt() to authenticated;
