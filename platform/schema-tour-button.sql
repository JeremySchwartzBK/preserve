-- The Tour's end button, set once for the studio (Jeremy, 2026-12-14: "if they update their intake flow they don't have
-- to revise every single tour"). Every Tour without a button of its own shows the studio's; a Preserve can still have
-- its own (the 'cta' credit pin, as before), and removing that one goes back to the studio's. Existing Tours keep the
-- button they have. The runner puts the button into each Preserve's Tour (tour:<id>.cta), so a change here queues all
-- the studio's Preserves. Changeable any time, like the Tour. Safe to run more than once.
-- Undo: drop table studio_cta cascade; drop function set_studio_cta, studio_cta_outbox.
create table if not exists studio_cta (
  studio_id   uuid primary key references studio (id) on delete cascade,
  label       text not null check (length(label) between 1 and 24),
  url         text not null check (url ~ '^https?://' and length(url) <= 2000),
  updated_at  timestamptz not null default now(),
  updated_by  uuid references person (id) on delete set null
);
alter table studio_cta enable row level security;
drop policy if exists studio_cta_read on studio_cta;
create policy studio_cta_read on studio_cta for select using (is_member(studio_id));
revoke insert, update, delete on studio_cta from anon, authenticated;

-- An empty link takes the studio's button away. The text defaults to "Get in touch", as on a Preserve's own button.
create or replace function set_studio_cta(label_t text, url_t text) returns void language plpgsql security definer set search_path = public as $$
declare s uuid := my_studio();
begin
  if s is null then raise exception 'not-found'; end if;
  url_t := btrim(coalesce(url_t, '')); label_t := left(coalesce(nullif(btrim(coalesce(label_t, '')), ''), 'Get in touch'), 24);
  if url_t = '' then delete from studio_cta where studio_id = s; return; end if;
  if url_t !~ '^https?://[^\s/]+\.[^\s]+$' or length(url_t) > 2000 then raise exception 'bad-url'; end if;
  insert into studio_cta (studio_id, label, url, updated_at, updated_by) values (s, label_t, url_t, now(), auth.uid())
  on conflict (studio_id) do update set label = excluded.label, url = excluded.url, updated_at = now(), updated_by = auth.uid();
end $$;
revoke execute on function set_studio_cta(text, text) from public, anon;
grant execute on function set_studio_cta(text, text) to authenticated;

create or replace function studio_cta_outbox() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into serving_outbox (copy_id) select id from copy where studio_id = coalesce(new.studio_id, old.studio_id) and status <> 'failed'
    on conflict (copy_id) do update set queued_at = now();
  return null;
end $$;
drop trigger if exists serving_outbox_studio_cta on studio_cta;
create trigger serving_outbox_studio_cta after insert or update or delete on studio_cta
  for each row execute function studio_cta_outbox();
