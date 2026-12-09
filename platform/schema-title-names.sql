-- A new Preserve's link name comes from its page title, once the title is known (product QA, 2026-12-09; Jeremy
-- agreed). request_copy names it from the first word of the address before anything is captured, so
-- hello-world-kosa.squarespace.com became ".../hello/" though the page is "Kosa Artist Residency". When the first
-- capture sets the title, a Preserve that still has only that first name, and was never accepted, is renamed from the
-- title ("Home | Kosa Artist Residency" -> kosa-artist-residency). The first name keeps redirecting, as after any
-- rename. A name the owner chose, or a title that gives nothing usable, leaves the name as it is.
-- Safe to run again.

create or replace function title_slug(title text) returns text language plpgsql immutable as $$
declare part text; s text;
begin
  -- Titles are often "Page | Site": the first part that isn't a generic page name.
  foreach part in array regexp_split_to_array(coalesce(title, ''), '\s+[|—–·:-]\s+') loop
    s := lower(translate(part, 'ÀÁÂÃÄÅàáâãäåÇçÈÉÊËèéêëÌÍÎÏìíîïÑñÒÓÔÕÖØòóôõöøÙÚÛÜùúûüÝýÿ', 'AAAAAAaaaaaaCcEEEEeeeeIIIIiiiiNnOOOOOOooooooUUUUuuuuYyy'));
    s := trim(both '-' from regexp_replace(replace(s, '&', 'and'), '[^a-z0-9]+', '-', 'g'));
    if length(s) > 50 then s := regexp_replace(left(s, 51), '-[^-]*$', ''); end if;
    s := trim(both '-' from left(s, 50));
    if s <> '' and s not in ('home', 'homepage', 'home-page', 'index', 'welcome', 'untitled', 'new-page', 'page') then return s; end if;
  end loop;
  return null;
end $$;

create or replace function name_copy_from_title() returns trigger language plpgsql security definer set search_path = public as $$
declare base text; nm text; n int := 1;
begin
  if new.live_version is not null or (select count(*) from copy_name where copy_id = new.id) <> 1 then return new; end if;
  base := title_slug(new.title);
  if base is null then return new; end if;
  nm := base;
  while exists (select 1 from copy_name where studio_id = new.studio_id and name = nm and copy_id <> new.id) loop n := n + 1; nm := base || '-' || n; end loop;
  if exists (select 1 from copy_name where copy_id = new.id and name = nm) then return new; end if;
  update copy_name set is_current = false where copy_id = new.id and is_current;
  insert into copy_name (studio_id, name, copy_id, is_current) values (new.studio_id, nm, new.id, true);
  return new;
end $$;

revoke execute on function name_copy_from_title() from public, anon, authenticated;

drop trigger if exists copy_name_from_title on copy;
create trigger copy_name_from_title after update of title on copy for each row
  when (old.title is null and new.title is not null) execute function name_copy_from_title();
