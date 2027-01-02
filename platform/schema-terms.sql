-- Agreeing to the Terms of Use when a Preserve starts (Jeremy, 2026-12-30). Load after schema-email-start.sql.
--
-- The per-font "I have the rights" question goes: the Terms of Use carry one blanket promise instead (by making a
-- Preserve of a site that uses fonts the owner added, the person says they have the right to use them). Every way to
-- start a Preserve says "By starting a Preserve, you agree to our Terms of Use" (app.js termsLine), so each new
-- Preserve records which terms were agreed to and when. A Preserve with no terms recorded (one started before the
-- terms went live) keeps the old per-font question in review.
--
-- Off until the terms are live: terms_setting.version is null, so nothing is recorded and review asks per font as
-- before. Going live, in this order: the app with config.js TERMS_VERSION set, then
--   update terms_setting set version = '<the same version>';
-- (the other way round would record an agreement to a line nobody was shown). Turning it off: set version back to
-- null; Preserves already started keep what they agreed to.

create table if not exists terms_setting (
  only_row boolean primary key default true check (only_row),
  version  text                      -- the Terms of Use version every start screen shows; null = not live yet
);
insert into terms_setting (only_row) values (true) on conflict do nothing;
alter table terms_setting enable row level security;   -- no policies: read only by the trigger below

alter table copy add column if not exists terms_version text;
alter table copy add column if not exists terms_agreed_at timestamptz;

-- Every start goes through request_copy_in (signed in, with extra pages, or with just an email), and that is the only
-- place a person's start inserts a copy. A gifted copy (schema-gifts.sql, PR 658: cloned_from set) records nothing
-- here: it carries the giver's font decisions and its recipient is never asked about fonts (Jeremy, 2026-12-30).
-- Made-for-you Preserves record theirs when claimed. cloned_from is read through jsonb so this loads before that file.
create or replace function copy_terms_at_start() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.terms_version is null and to_jsonb(new) ->> 'cloned_from' is null then
    select version into new.terms_version from terms_setting;
    if new.terms_version is not null then new.terms_agreed_at := now(); end if;
  end if;
  return new;
end $$;
revoke execute on function copy_terms_at_start() from public, anon, authenticated;
drop trigger if exists copy_terms_at_start on copy;
create trigger copy_terms_at_start before insert on copy for each row execute function copy_terms_at_start();
