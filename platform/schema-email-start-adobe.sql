-- Connect Adobe Creative Cloud from the waiting page of a Preserve started with just an email (Jeremy, 2026-12-22).
-- The start page's private link (email_start.token) stands in for a sign-in, but only for a studio that nobody has
-- signed in to yet (studio.pending_email): a token can never change the Adobe key of an account someone already uses,
-- and it never replaces a key that is already there. Once they sign in from the ready email, the studio is theirs and
-- the key comes with it (handle_new_user adopts the studio). Re-runnable.

-- Same steps as connect_adobe (schema-adobe.sql), for the studio the start belongs to.
create or replace function connect_adobe_for_start(tok text, api_key text) returns text language plpgsql security definer set search_path = public as $$
declare s uuid; guest boolean; cur studio_adobe; sid uuid;
begin
  select c.studio_id, st.pending_email is not null into s, guest
    from email_start r join copy c on c.id = r.copy_id join studio st on st.id = c.studio_id where r.token = tok;
  if s is null then raise exception 'not-found'; end if;
  if not guest then raise exception 'sign-in-first'; end if;
  api_key := btrim(api_key);
  if api_key !~ '^[A-Za-z0-9]{20,80}$' then raise exception 'not-an-adobe-key'; end if;
  select * into cur from studio_adobe where studio_id = s for update;
  if cur.secret_id is not null then return 'already'; end if;
  sid := vault.create_secret(api_key, 'adobe-fonts:' || s || ':' || gen_random_uuid(), 'Adobe Fonts API key for a studio');
  insert into studio_adobe (studio_id, secret_id, state, connected_at, changed_at)
    values (s, sid, 'checking', now(), now())
    on conflict (studio_id) do update set secret_id = sid, state = 'checking', problem = null, connected_at = now(), changed_by = null, changed_at = now();
  insert into studio_adobe_log (studio_id, event) values (s, 'connect');
  return 'connected';
end $$;

-- start_status also says whether Adobe is connected for that studio and whether it's still a guest studio, so the
-- waiting page shows the Adobe step only where it can be used.
create or replace function start_status(tok text) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r email_start; c copy; j copy_job; guest boolean; ad text;
begin
  select * into r from email_start where token = tok;
  if r.token is null then raise exception 'not-found'; end if;
  select * into c from copy where id = r.copy_id;
  select * into j from copy_job where copy_id = c.id order by attempt desc limit 1;
  select st.pending_email is not null into guest from studio st where st.id = c.studio_id;
  select case when a.secret_id is null then null else a.state end into ad from studio_adobe a where a.studio_id = c.studio_id;
  return jsonb_build_object(
    'id', c.id, 'url', c.source_url, 'title', c.title, 'status', c.status, 'created', c.created_at,
    'pages', coalesce(c.page_count, 1), 'email', r.email, 'emailed', c.ready_emailed_at is not null,
    'changeable', c.ready_emailed_at is null and r.changes < 3,
    'guest', coalesce(guest, false), 'adobe', ad,
    'job', jsonb_build_object('attempt', j.attempt, 'state', j.state, 'step', j.step, 'startedAt', j.started_at, 'tries', j.tries,
      'code', j.verdict -> 'reasons' -> 0 ->> 'code'),
    'queue', case when j.state = 'queued' then jsonb_build_object(
      'ahead', (select count(*) from copy_job t where t.state = 'queued' and t.id <> j.id
                 and (t.priority > j.priority or (t.priority = j.priority and t.queued_at < j.queued_at))),
      'working', (select count(*) from copy_job w where w.state = 'working' and w.lease_until >= now()),
      'slots', 2) else null end);
end $$;

revoke execute on function connect_adobe_for_start(text, text) from public;
grant execute on function connect_adobe_for_start(text, text) to anon, authenticated;
