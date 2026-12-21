-- Saved picks vs what visitors see (Jeremy, 2026-12-15, Settings copy review): the brand and the Tour CTA save as
-- the owner picks them, but visitors only see them after "Apply brand to all Preserves" / "Apply CTA to all
-- Preserves". "Apply default styling" puts the standard look back and keeps the picks; "Clear" takes the studio's
-- CTA away. The runner publishes only the applied record (applied), so typing and picking never reach visitors, and
-- only a change to what is applied queues the studio's Preserves.
-- Run after schema-brand.sql, schema-brand-fonts.sql and schema-tour-button.sql. Safe to run more than once: what
-- visitors already see is copied into applied only the first time.
-- Undo: alter table studio_brand drop column applied; alter table studio_cta drop column applied; drop function
-- apply_studio_brand, apply_studio_cta, clear_studio_cta; re-run schema-brand.sql, schema-tour-button.sql.

do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'studio_brand' and column_name = 'applied') then
    alter table studio_brand add column applied jsonb;
    update studio_brand set applied = jsonb_build_object('panel', panel, 'ink', ink, 'accent', accent, 'onAccent', on_accent, 'shape', shape, 'fonts', fonts) where is_on;
  end if;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'studio_cta' and column_name = 'applied') then
    alter table studio_cta add column applied jsonb;
    update studio_cta set applied = jsonb_build_object('label', label, 'url', url);
  end if;
end $$;

-- The CTA's saved text and link are whatever was typed (checked when applied).
alter table studio_cta drop constraint if exists studio_cta_label_check, drop constraint if exists studio_cta_url_check;
alter table studio_cta drop constraint if exists studio_cta_draft_check;
alter table studio_cta add constraint studio_cta_draft_check check (length(label) <= 24 and length(url) <= 2000);

-- Saving the brand's colors and shape no longer turns it on or off (turn_on is ignored; apply_studio_brand does that).
create or replace function set_studio_brand(turn_on boolean, panel_c text, ink_c text, accent_c text, on_accent_c text, shape_c text)
returns void language plpgsql security definer set search_path = public as $$
declare s uuid := my_studio();
begin
  if s is null then raise exception 'not-found'; end if;
  panel_c := lower(btrim(coalesce(panel_c, ''))); ink_c := lower(btrim(coalesce(ink_c, '')));
  accent_c := lower(btrim(coalesce(accent_c, ''))); on_accent_c := lower(btrim(coalesce(on_accent_c, '')));
  if not (panel_c ~ '^#[0-9a-f]{6}$' and ink_c ~ '^#[0-9a-f]{6}$' and accent_c ~ '^#[0-9a-f]{6}$' and on_accent_c ~ '^#[0-9a-f]{6}$') then raise exception 'bad-color'; end if;
  if coalesce(shape_c, '') not in ('square', 'rounded', 'pill') then raise exception 'bad-shape'; end if;
  insert into studio_brand (studio_id, panel, ink, accent, on_accent, shape, updated_at, updated_by)
  values (s, panel_c, ink_c, accent_c, on_accent_c, shape_c, now(), auth.uid())
  on conflict (studio_id) do update set panel = excluded.panel, ink = excluded.ink, accent = excluded.accent,
    on_accent = excluded.on_accent, shape = excluded.shape, updated_at = now(), updated_by = auth.uid();
end $$;

-- true: visitors see the saved picks (copied, so later picks wait for the next Apply). false: the standard look.
create or replace function apply_studio_brand(use_brand boolean) returns void language plpgsql security definer set search_path = public as $$
declare s uuid := my_studio(); b studio_brand;
begin
  if s is null then raise exception 'not-found'; end if;
  if not coalesce(use_brand, false) then
    update studio_brand set applied = null, is_on = false, updated_at = now(), updated_by = auth.uid() where studio_id = s;
    return;
  end if;
  select * into b from studio_brand where studio_id = s;
  if not found then raise exception 'no-brand'; end if;
  update studio_brand set is_on = true, updated_at = now(), updated_by = auth.uid(),
    applied = jsonb_build_object('panel', b.panel, 'ink', b.ink, 'accent', b.accent, 'onAccent', b.on_accent, 'shape', b.shape, 'fonts', b.fonts)
  where studio_id = s;
end $$;
revoke execute on function apply_studio_brand(boolean) from public, anon;
grant execute on function apply_studio_brand(boolean) to authenticated;

-- The CTA as typed; an empty pair is kept (the applied one stays until Clear).
create or replace function set_studio_cta(label_t text, url_t text) returns void language plpgsql security definer set search_path = public as $$
declare s uuid := my_studio();
begin
  if s is null then raise exception 'not-found'; end if;
  label_t := left(btrim(coalesce(label_t, '')), 24); url_t := left(btrim(coalesce(url_t, '')), 2000);
  insert into studio_cta (studio_id, label, url, updated_at, updated_by) values (s, label_t, url_t, now(), auth.uid())
  on conflict (studio_id) do update set label = excluded.label, url = excluded.url, updated_at = now(), updated_by = auth.uid();
end $$;

-- Every Tour without a CTA of its own shows the saved one. The text defaults to "Get in touch", as on a Preserve's own.
create or replace function apply_studio_cta() returns void language plpgsql security definer set search_path = public as $$
declare s uuid := my_studio(); c studio_cta;
begin
  if s is null then raise exception 'not-found'; end if;
  select * into c from studio_cta where studio_id = s;
  if not found or c.url = '' then raise exception 'no-link'; end if;
  if c.url !~ '^https?://[^\s/]+\.[^\s]+$' then raise exception 'bad-url'; end if;
  update studio_cta set applied = jsonb_build_object('label', coalesce(nullif(c.label, ''), 'Get in touch'), 'url', c.url), updated_at = now(), updated_by = auth.uid()
  where studio_id = s;
end $$;
revoke execute on function apply_studio_cta() from public, anon;
grant execute on function apply_studio_cta() to authenticated;

-- Takes the studio's CTA away, saved text and link included.
create or replace function clear_studio_cta() returns void language plpgsql security definer set search_path = public as $$
declare s uuid := my_studio();
begin
  if s is null then raise exception 'not-found'; end if;
  delete from studio_cta where studio_id = s;
end $$;
revoke execute on function clear_studio_cta() from public, anon;
grant execute on function clear_studio_cta() to authenticated;

-- Only a change to what visitors see queues the studio's Preserves.
create or replace function studio_brand_outbox() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and old.applied is not distinct from new.applied then return null; end if;
  if tg_op = 'INSERT' and new.applied is null then return null; end if;
  insert into serving_outbox (copy_id) select id from copy where studio_id = coalesce(new.studio_id, old.studio_id) and status <> 'failed'
    on conflict (copy_id) do update set queued_at = now();
  return null;
end $$;
create or replace function studio_cta_outbox() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and old.applied is not distinct from new.applied then return null; end if;
  if tg_op = 'INSERT' and new.applied is null then return null; end if;
  if tg_op = 'DELETE' and old.applied is null then return null; end if;
  insert into serving_outbox (copy_id) select id from copy where studio_id = coalesce(new.studio_id, old.studio_id) and status <> 'failed'
    on conflict (copy_id) do update set queued_at = now();
  return null;
end $$;
