-- "We fixed what you raised" (Jeremy, 2026-12-07; build OK'd 2026-12-30): an email when our team hands a manual
-- review back (copy.manual_review_at cleared, schema-refined-review.sql), saying issue by issue what we changed.
-- Wording: the Preserve emails doc, section 4, "We fixed what you raised"; Jeremy approves changes there.
-- - The team hands a case back with hand_back_manual_review(copy, notes, unfixed): notes = [{"issue", "change"}],
--   one per issue they raised, in plain words; unfixed = one plain sentence on anything we couldn't fix, or null.
--   That one call clears manual_review_at (Accept and Refine open again) and queues the email. Team only.
-- - handback_emails_from null keeps the email off (the hand-back itself still works). A hand-back older than 3 days
--   is never sent, so turning it on doesn't email about old cases. Example accounts are skipped. Safe to run again.

alter table email_settings add column if not exists handback_emails_from timestamptz;

create table if not exists manual_review_handback (
  id          uuid primary key default gen_random_uuid(),
  copy_id     text not null references copy (id) on delete cascade,
  notes       jsonb not null check (jsonb_typeof(notes) = 'array' and jsonb_array_length(notes) > 0),
  unfixed     text,
  asked_at    timestamptz,                 -- the manual_review_at it answers
  created_at  timestamptz not null default now(),
  emailed_at  timestamptz
);
create index if not exists manual_review_handback_copy on manual_review_handback (copy_id, created_at desc);
alter table manual_review_handback enable row level security;   -- no policies: team and runner only

create or replace function hand_back_manual_review(cid text, notes jsonb, unfixed text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare c copy; hid uuid; n jsonb;
begin
  select * into c from copy where id = cid for update;
  if not found then raise exception 'no-such-copy'; end if;
  if c.manual_review_at is null then raise exception 'not-with-our-team'; end if;
  if jsonb_typeof(notes) is distinct from 'array' or jsonb_array_length(notes) = 0 then raise exception 'notes-needed'; end if;
  for n in select * from jsonb_array_elements(notes) loop
    if coalesce(btrim(n->>'issue'), '') = '' or coalesce(btrim(n->>'change'), '') = '' then raise exception 'each-note-needs-issue-and-change'; end if;
  end loop;
  insert into manual_review_handback (copy_id, notes, unfixed, asked_at)
    values (cid, notes, nullif(btrim(coalesce(unfixed, '')), ''), c.manual_review_at) returning id into hid;
  update copy set manual_review_at = null, updated_at = now() where id = cid;
  return hid;
end $$;

-- Hand-backs to email: the latest per Preserve, once it is back in review.
create or replace function handback_email_outbox()
returns table (handback_id uuid, copy_id text, email text, person_name text, title text, url text,
               notes jsonb, unfixed text)
language sql stable security definer set search_path = public as $$
  select h.id, c.id, p.email, p.name, c.title, c.source_url, h.notes, h.unfixed
  from manual_review_handback h join copy c on c.id = h.copy_id join studio s on s.id = c.studio_id
  cross join email_settings es
  join lateral (select pp.email, pp.name from studio_member m join person pp on pp.id = m.person_id
                where m.studio_id = s.id order by (m.role = 'owner') desc, m.created_at limit 1) p on true
  where es.handback_emails_from is not null and h.emailed_at is null
    and h.created_at >= es.handback_emails_from and h.created_at > now() - interval '3 days'
    and h.id = (select k.id from manual_review_handback k where k.copy_id = c.id order by k.created_at desc limit 1)
    and c.status = 'review' and c.manual_review_at is null
    and p.email is not null and p.email !~* '@([^@]*\.)?example\.(com|org|net)$'  -- test accounts
  order by h.created_at limit 20;
$$;

create or replace function mark_handback_emailed(hid uuid) returns void language sql security definer set search_path = public as $$
  update manual_review_handback set emailed_at = now() where id = hid and emailed_at is null;
$$;

revoke all on manual_review_handback from public, anon, authenticated;
revoke execute on function hand_back_manual_review(text, jsonb, text), handback_email_outbox(), mark_handback_emailed(uuid)
  from public, anon, authenticated;
grant execute on function handback_email_outbox(), mark_handback_emailed(uuid) to preserve_runner;
