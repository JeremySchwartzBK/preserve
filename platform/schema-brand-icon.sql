-- The studio's icon on the Tour's "Take the design tour" pill, in place of the white dot (Jeremy, 2026-12-14: a tester
-- wanted her favicon there). Part of the brand: saved as picked (one of the icons the brand reader found, or none),
-- shown to visitors only once the brand is applied. The runner fetches the file into R2 (brand-fonts.mjs) and the
-- viewer serves it from /_p/bi/. Safe to run twice.
-- Undo: alter table studio_brand drop column icon; drop function set_studio_brand_icon; re-run schema-brand-apply.sql.

alter table studio_brand add column if not exists icon text;
alter table studio_brand drop constraint if exists studio_brand_icon_check;
alter table studio_brand add constraint studio_brand_icon_check check (icon is null or (icon ~ '^https?://[a-z0-9.-]+\.[a-z]{2,}(:443)?/' and length(icon) <= 1000));

-- null or '' takes it away. Needs the brand's colors saved first (the pill's colors come with it).
create or replace function set_studio_brand_icon(url_t text) returns void language plpgsql security definer set search_path = public as $$
declare s uuid := my_studio();
begin
  if s is null then raise exception 'not-found'; end if;
  url_t := nullif(btrim(coalesce(url_t, '')), '');
  if url_t is not null and (url_t !~ '^https?://[a-z0-9.-]+\.[a-z]{2,}(:443)?/' or length(url_t) > 1000) then raise exception 'bad-url'; end if;
  update studio_brand set icon = url_t, updated_at = now(), updated_by = auth.uid() where studio_id = s;
  if not found then raise exception 'no-brand'; end if;
end $$;
revoke execute on function set_studio_brand_icon(text) from public, anon;
grant execute on function set_studio_brand_icon(text) to authenticated;

-- Applying the brand now carries the icon too.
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
    applied = jsonb_strip_nulls(jsonb_build_object('panel', b.panel, 'ink', b.ink, 'accent', b.accent, 'onAccent', b.on_accent, 'shape', b.shape, 'fonts', b.fonts, 'icon', b.icon))
  where studio_id = s;
end $$;
revoke execute on function apply_studio_brand(boolean) from public, anon;
grant execute on function apply_studio_brand(boolean) to authenticated;
