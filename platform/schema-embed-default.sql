-- The studio's default embed frame (Jeremy, 2026-12-14, plan doc): none, a thin line or a browser window; the line's
-- color (a preset, or "My brand color", stored as 'brand' so it follows the brand's accent when a code is copied);
-- corners. Each new embed code starts from it and can still be changed for one Preserve. Codes already pasted on a site
-- keep the frame they were copied with (the frame is part of the code), so nothing here reaches visitors.
-- Safe to run more than once. Undo: drop table studio_embed cascade; drop function set_studio_embed.
create table if not exists studio_embed (
  studio_id   uuid primary key references studio (id) on delete cascade,
  kind        text not null check (kind in ('none', 'line', 'browser')),
  color       text not null check (color = 'brand' or color ~ '^#[0-9a-f]{6}$'),
  corners     text not null check (corners in ('subtle', 'square')),
  updated_at  timestamptz not null default now(),
  updated_by  uuid references person (id) on delete set null
);
alter table studio_embed enable row level security;
drop policy if exists studio_embed_read on studio_embed;
create policy studio_embed_read on studio_embed for select using (is_member(studio_id));
revoke insert, update, delete on studio_embed from anon, authenticated;

create or replace function set_studio_embed(kind_t text, color_t text, corners_t text) returns void language plpgsql security definer set search_path = public as $$
declare s uuid := my_studio();
begin
  if s is null then raise exception 'not-found'; end if;
  color_t := lower(btrim(coalesce(color_t, '')));
  if coalesce(kind_t, '') not in ('none', 'line', 'browser') or coalesce(corners_t, '') not in ('subtle', 'square')
     or not (color_t = 'brand' or color_t ~ '^#[0-9a-f]{6}$') then raise exception 'bad-frame'; end if;
  insert into studio_embed (studio_id, kind, color, corners, updated_at, updated_by) values (s, kind_t, color_t, corners_t, now(), auth.uid())
  on conflict (studio_id) do update set kind = excluded.kind, color = excluded.color, corners = excluded.corners, updated_at = now(), updated_by = auth.uid();
end $$;
revoke execute on function set_studio_embed(text, text, text) from public, anon;
grant execute on function set_studio_embed(text, text, text) to authenticated;
