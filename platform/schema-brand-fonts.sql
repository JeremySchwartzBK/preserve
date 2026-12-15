-- Brand fonts (Jeremy, 2026-12-15; plan https://claude.ai/artifact/Na7LWmrXoNZk12PNcMd5e7): a heading font and a body
-- font for the Tour and the snapshot note, on all the studio's Preserves, like the brand colors. Three kinds, all in
-- the first version (Jeremy's pick):
--   free        an open font by its Google Fonts name; we serve its files
--   substitute  the closest free font in place of one the studio can't use as it is (kept with the original's name)
--   adobe       a font from the studio's own Adobe Fonts connection (added to its kit; Adobe serves it)
--   upload      a font file the studio's own site serves, on the studio's word that it may use it on the web
--               ("I have the rights", recorded with who and when); we keep and serve a copy
-- Standard (our fonts) is no entry. Safe to run more than once.
-- Undo: alter table studio_brand drop column fonts; drop function set_studio_brand_fonts.

alter table studio_brand add column if not exists fonts jsonb not null default '{}';

create or replace function brand_font_ok(f jsonb, s uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare u text; x jsonb; n int := 0;
begin
  if f is null or f = 'null'::jsonb then return null; end if;
  if jsonb_typeof(f) <> 'object' or coalesce(f->>'use', '') not in ('free', 'substitute', 'adobe', 'upload') then raise exception 'bad-font'; end if;
  if coalesce(f->>'family', '') !~ '^[A-Za-z0-9][A-Za-z0-9 ._''-]{0,79}$' then raise exception 'bad-font'; end if;
  if f->>'use' = 'substitute' and coalesce(f->>'of', '') !~ '^[^<>"]{1,80}$' then raise exception 'bad-font'; end if;
  if f->>'use' = 'adobe' and not exists (select 1 from studio_adobe a where a.studio_id = s and a.secret_id is not null) then raise exception 'adobe-not-connected'; end if;
  if f->>'use' = 'upload' then
    if coalesce((f->>'rights')::boolean, false) is not true then raise exception 'font-rights'; end if;
    if jsonb_typeof(f->'files') <> 'array' or jsonb_array_length(f->'files') not between 1 and 12 then raise exception 'bad-font'; end if;
    for x in select * from jsonb_array_elements(f->'files') loop
      u := x->>'url';
      if coalesce(u, '') !~ '^https?://[a-z0-9.-]+\.[a-z]{2,}(:443)?/' or length(u) > 1000 then raise exception 'bad-font'; end if;
      if coalesce(x->>'weight', '') !~ '^([1-9]00( [1-9]00)?|normal|bold)$' or coalesce(x->>'style', '') not in ('normal', 'italic', 'oblique') then raise exception 'bad-font'; end if;
    end loop;
    -- Who vouched for the font, and when.
    return jsonb_build_object('use', 'upload', 'family', f->>'family', 'files', f->'files', 'rights', true, 'rights_by', auth.uid(), 'rights_at', now());
  end if;
  return jsonb_strip_nulls(jsonb_build_object('use', f->>'use', 'family', f->>'family', 'of', case when f->>'use' = 'substitute' then f->>'of' end));
end $$;
revoke execute on function brand_font_ok(jsonb, uuid) from public, anon, authenticated;

create or replace function set_studio_brand_fonts(heading jsonb, body jsonb) returns void language plpgsql security definer set search_path = public as $$
declare s uuid := my_studio(); v jsonb;
begin
  if s is null then raise exception 'not-found'; end if;
  v := jsonb_strip_nulls(jsonb_build_object('heading', brand_font_ok(heading, s), 'body', brand_font_ok(body, s)));
  insert into studio_brand (studio_id, fonts, updated_at, updated_by) values (s, v, now(), auth.uid())
  on conflict (studio_id) do update set fonts = excluded.fonts, updated_at = now(), updated_by = auth.uid();
end $$;
revoke execute on function set_studio_brand_fonts(jsonb, jsonb) from public, anon;
grant execute on function set_studio_brand_fonts(jsonb, jsonb) to authenticated;
