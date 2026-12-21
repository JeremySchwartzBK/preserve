-- The studio's brand on what we lay over its Preserves (Jeremy, 2026-12-14; plan
-- https://claude.ai/artifact/Na7LWmrXoNZk12PNcMd5e7): the Tour button, panel, cards and stop markers, and the
-- "snapshot" note. One record per studio, never copied into a Preserve: the runner publishes it once per studio
-- (lookup brand:<studio slug>) and the viewer reads it on every visit, so a change shows on every Preserve, accepted
-- ones included. The preserved page itself is never touched. Off until the owner turns it on; turning it off keeps
-- the choices. This step holds the colors and button shape typed in by hand; fonts and the favicon come later.
-- Changeable any time, like the Tour. Safe to run more than once.
-- Undo: drop table studio_brand cascade; drop function set_studio_brand, studio_brand_outbox.
create table if not exists studio_brand (
  studio_id   uuid primary key references studio (id) on delete cascade,
  is_on       boolean not null default false,
  panel       text not null default '#ffffff' check (panel ~ '^#[0-9a-f]{6}$'),     -- Tour panel and card background
  ink         text not null default '#1d1a24' check (ink ~ '^#[0-9a-f]{6}$'),       -- text on the panel
  accent      text not null default '#1d1a24' check (accent ~ '^#[0-9a-f]{6}$'),    -- Tour button, stop markers, main buttons, the note
  on_accent   text not null default '#ffffff' check (on_accent ~ '^#[0-9a-f]{6}$'), -- text on the accent
  shape       text not null default 'pill' check (shape in ('square', 'rounded', 'pill')),
  updated_at  timestamptz not null default now(),
  updated_by  uuid references person (id) on delete set null
);
alter table studio_brand enable row level security;
drop policy if exists studio_brand_read on studio_brand;
create policy studio_brand_read on studio_brand for select using (is_member(studio_id));
revoke insert, update, delete on studio_brand from anon, authenticated;

-- Colors as #rrggbb (any case; stored lower case). A bad color or shape is turned down with why.
create or replace function set_studio_brand(turn_on boolean, panel_c text, ink_c text, accent_c text, on_accent_c text, shape_c text)
returns void language plpgsql security definer set search_path = public as $$
declare s uuid := my_studio();
begin
  if s is null then raise exception 'not-found'; end if;
  panel_c := lower(btrim(coalesce(panel_c, ''))); ink_c := lower(btrim(coalesce(ink_c, '')));
  accent_c := lower(btrim(coalesce(accent_c, ''))); on_accent_c := lower(btrim(coalesce(on_accent_c, '')));
  if not (panel_c ~ '^#[0-9a-f]{6}$' and ink_c ~ '^#[0-9a-f]{6}$' and accent_c ~ '^#[0-9a-f]{6}$' and on_accent_c ~ '^#[0-9a-f]{6}$') then raise exception 'bad-color'; end if;
  if coalesce(shape_c, '') not in ('square', 'rounded', 'pill') then raise exception 'bad-shape'; end if;
  insert into studio_brand (studio_id, is_on, panel, ink, accent, on_accent, shape, updated_at, updated_by)
  values (s, coalesce(turn_on, false), panel_c, ink_c, accent_c, on_accent_c, shape_c, now(), auth.uid())
  on conflict (studio_id) do update set is_on = excluded.is_on, panel = excluded.panel, ink = excluded.ink, accent = excluded.accent,
    on_accent = excluded.on_accent, shape = excluded.shape, updated_at = now(), updated_by = auth.uid();
end $$;
revoke execute on function set_studio_brand(boolean, text, text, text, text, text) from public, anon;
grant execute on function set_studio_brand(boolean, text, text, text, text, text) to authenticated;

-- A change reaches the viewer through the runner's serving pass: each of the studio's Preserves is queued, and the
-- pass publishes the studio's one brand record (it notices the change on any of them).
create or replace function studio_brand_outbox() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into serving_outbox (copy_id) select id from copy where studio_id = coalesce(new.studio_id, old.studio_id) and status <> 'failed'
    on conflict (copy_id) do update set queued_at = now();
  return null;
end $$;
drop trigger if exists serving_outbox_studio_brand on studio_brand;
create trigger serving_outbox_studio_brand after insert or update or delete on studio_brand
  for each row execute function studio_brand_outbox();
