-- AI-written Tour drafts (Jeremy, 2026-12-07; harness/tour-draft.mjs). The designer can ask once per Preserve, during
-- review or after accept, for a drafted Tour: an intro card (the strategic challenge and two or three goals) and Tour
-- stops. They may give a link to their case study or paste text; the box is optional. There is no second draft
-- ("Skip the rewrite altogether"), so a Preserve has at most one tour_draft row.
-- The runner writes the draft as copy_pin rows of kind 'tour-draft', which visitors never see (the runner serves only
-- kind 'tour'). The designer keeps a suggestion (the app changes its kind to 'tour') or discards it (deletes the row).
-- The intro is a pin with no block (meta.intro = true); when kept it becomes a 'tour' row with no block, which the
-- Tour shows as its first card.
-- Undo: drop table tour_draft cascade; drop table studio_voice; drop function request_tour_draft, claim_tour_draft, set_studio_voice; delete from copy_pin where
-- kind = 'tour-draft'; put the kind check back as it was in schema-findings.sql. Safe to run more than once.

alter table copy_pin drop constraint if exists copy_pin_kind_check;
alter table copy_pin add constraint copy_pin_kind_check check (kind in ('tour', 'credit', 'issue', 'finding', 'tour-draft'));

create table if not exists tour_draft (
  copy_id       text primary key references copy (id) on delete cascade,
  source        text not null default '' check (length(source) <= 20000),  -- the designer's box: a link or text
  state         text not null default 'queued' check (state in ('queued', 'working', 'done', 'failed')),
  requested_by  uuid references person (id) on delete set null,
  requested_at  timestamptz not null default now(),
  started_at    timestamptz,
  finished_at   timestamptz,
  worker_id     text,
  lease_until   timestamptz,
  tries         int not null default 0,
  error         text,                -- shown to the designer
  meta          jsonb not null default '{}'  -- cost, tokens, model, how the source was read (ours, for triage)
);
alter table tour_draft enable row level security;
drop policy if exists tour_draft_read on tour_draft;
create policy tour_draft_read on tour_draft for select using (exists (select 1 from copy c where c.id = copy_id and is_member(c.studio_id)));
revoke insert, update, delete on tour_draft from anon, authenticated;

-- Voice guide and project brief (Jeremy, 2026-12-08): two upload slots next to the Generate Tour with AI box.
--   - Writing voice (a text or Markdown file such as voice.md) is saved for the studio, so later Preserves use it too.
--     On any one Preserve the owner can leave it out; uploading a new one replaces it from then on.
--   - Project brief (text, Markdown or PDF) is for this Preserve only.
-- Each ask keeps its own copy of the voice it used, so a later upload never changes what an earlier draft was given.
create table if not exists studio_voice (
  studio_id   uuid primary key references studio (id) on delete cascade,
  file_name   text not null default '' check (length(file_name) <= 200),
  body        text not null check (length(body) between 1 and 30000),
  updated_at  timestamptz not null default now(),
  updated_by  uuid references person (id) on delete set null
);
alter table studio_voice enable row level security;
drop policy if exists studio_voice_read on studio_voice;
create policy studio_voice_read on studio_voice for select using (is_member(studio_id));
revoke insert, update, delete on studio_voice from anon, authenticated;

create or replace function set_studio_voice(fname text, txt text) returns void language plpgsql security definer set search_path = public as $$
declare s uuid := my_studio();
begin
  if s is null then raise exception 'not-found'; end if;
  txt := btrim(coalesce(txt, ''));
  if txt = '' then raise exception 'empty-file'; end if;
  if length(txt) > 30000 then raise exception 'file-too-long'; end if;
  insert into studio_voice (studio_id, file_name, body, updated_at, updated_by) values (s, left(coalesce(fname, ''), 200), txt, now(), auth.uid())
  on conflict (studio_id) do update set file_name = excluded.file_name, body = excluded.body, updated_at = now(), updated_by = auth.uid();
end $$;
revoke execute on function set_studio_voice(text, text) from public, anon;
grant execute on function set_studio_voice(text, text) to authenticated;

alter table tour_draft add column if not exists voice text check (length(voice) <= 30000);
alter table tour_draft add column if not exists brief text check (length(brief) <= 40000);
alter table tour_draft add column if not exists brief_name text check (length(brief_name) <= 200);
alter table tour_draft add column if not exists brief_pdf bytea check (octet_length(brief_pdf) <= 5242880);

-- Ask for the draft. Once per Preserve, ever: a second ask is refused. The two upload slots (2026-12-08): use_voice: whether to use the studio's saved voice for this Preserve. brief: the
-- brief as text, or brief_pdf: a PDF, sent as base64 (up to 5 MB).
drop function if exists request_tour_draft(text, text);
create or replace function request_tour_draft(cid text, src text default '', use_voice boolean default true, brief text default '', brief_name text default '', brief_pdf text default '')
returns void language plpgsql security definer set search_path = public as $$
declare c copy; pdf bytea; v text;
begin
  select * into c from copy where id = cid and is_member(studio_id);
  if c.id is null then raise exception 'not-found'; end if;
  if c.status not in ('review', 'ready', 'paused', 'archived') or not exists (select 1 from copy_version where copy_id = cid) then raise exception 'not-ready'; end if;
  if length(coalesce(src, '')) > 20000 or length(coalesce(brief, '')) > 40000 then raise exception 'note-too-long'; end if;
  if coalesce(brief_pdf, '') <> '' then
    begin pdf := decode(brief_pdf, 'base64'); exception when others then raise exception 'not-a-pdf'; end;
    if substr(pdf, 1, 5) <> '\x255044462d'::bytea then raise exception 'not-a-pdf'; end if;
    if octet_length(pdf) > 5242880 then raise exception 'file-too-big'; end if;
  end if;
  if use_voice then select body into v from studio_voice where studio_id = c.studio_id; end if;
  insert into tour_draft (copy_id, source, requested_by, voice, brief, brief_name, brief_pdf)
  values (cid, coalesce(btrim(src), ''), auth.uid(), v, nullif(btrim(coalesce(brief, '')), ''), nullif(left(coalesce(brief_name, ''), 200), ''), pdf)
  on conflict (copy_id) do nothing;
  if not found then raise exception 'already-drafted'; end if;
  insert into serving_outbox (copy_id) values (cid) on conflict (copy_id) do nothing;
end $$;
revoke execute on function request_tour_draft(text, text, boolean, text, text, text) from public, anon;
grant execute on function request_tour_draft(text, text, boolean, text, text, text) to authenticated;

-- The runner takes the next draft, with a lease like copy jobs; a draft whose runner died three times fails.
create or replace function claim_tour_draft(worker text, lease_seconds int default 600)
returns table (copy_id text, source text, tries int, status text, page_id text)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
begin
  update tour_draft d set state = 'failed', finished_at = now(), worker_id = null, lease_until = null,
    error = 'Something went wrong on our side while drafting this Tour.'
  where d.state = 'working' and d.lease_until < now() and d.tries >= 3;
  return query
  update tour_draft d set state = 'working', worker_id = worker, lease_until = now() + make_interval(secs => lease_seconds), started_at = now(), tries = d.tries + 1
  where d.copy_id = (select t.copy_id from tour_draft t where t.state = 'queued' or (t.state = 'working' and t.lease_until < now())
                     order by t.requested_at for update skip locked limit 1)
  returning d.copy_id, d.source, d.tries, (select c.status from copy c where c.id = d.copy_id),
    (select p.page_id from copy_page p where p.copy_id = d.copy_id and p.path = '');
end $$;
revoke execute on function claim_tour_draft(text, int) from public, anon, authenticated;

-- No trigger of its own: request_tour_draft also queues the Preserve in serving_outbox, whose trigger wakes the runner
-- (schema-wake.sql) and which the host's once-a-minute check also looks at.
drop trigger if exists wake_on_tour_draft on tour_draft;
