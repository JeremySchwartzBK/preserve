-- Checks on the database rules (run by test-db.sh). Each line either passes silently or stops the run.
create schema t; grant usage on schema t to public;
-- The statement must fail with a message matching the pattern.
create function t.fails(q text, pattern text) returns void language plpgsql as $$
begin
  begin execute q; exception when others then
    if sqlerrm !~ pattern then raise exception 'expected error like "%", got "%": %', pattern, sqlerrm, q; end if;
    return;
  end;
  raise exception 'expected error like "%", but it worked: %', pattern, q;
end $$;
create function t.is(got anyelement, want anyelement, what text) returns void language plpgsql as $$
begin if got is distinct from want then raise exception '%: got %, want %', what, got, want; end if; end $$;
create function t.as_user(u uuid) returns void language sql as $$ select set_config('request.jwt.claim.sub', u::text, false) $$;
grant execute on all functions in schema t to public;

-- Two people sign up; each gets a studio.
insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000000a', 'ann@example.com'), ('00000000-0000-0000-0000-00000000000b', 'bob@example.com');
select t.is((select count(*)::int from studio), 2, 'a studio per person');
update studio set copy_limit = 100, daily_limit = 3;

-- Not signed in: no functions at all.
set role anon;
select t.fails($$select request_copy('https://www.example-site.com/')$$, 'permission denied');
select t.fails($$select studio_copy_count('00000000-0000-0000-0000-00000000000a')$$, 'permission denied');
reset role;

-- Ann, signed in.
set role authenticated; select t.as_user('00000000-0000-0000-0000-00000000000a');
select t.fails($$select claim_copy_job('x')$$, 'permission denied');
select t.fails($$select enforce_copy_limit(my_studio())$$, 'permission denied');
-- Only ordinary public addresses.
select t.fails(format('select request_copy(%L)', u), 'bad-url') from unnest(array[
  'http://127.0.0.1/', 'http://localhost/', 'http://localhost:8080/health', 'https://www.site.com:8443/', 'https://user:pw@site.com/',
  'http://169.254.169.254/latest/meta-data', 'https://intranet/', 'http://[::1]/', 'https://db.internal/', 'https://printer.local/',
  'ftp://site.com/', 'https://site.com/a b', 'javascript:alert(1)', 'https://10.0.0.5/admin']) u;
select request_copy('https://www.first-site.com/');
select request_copy('https://second-site.co.uk/work?x=1');
select request_copy('http://third.squarespace.com');
-- The fourth in 24 hours is turned down, and deleting one doesn't give the allowance back.
select t.fails($$select request_copy('https://fourth-site.com/')$$, 'daily-limit');
select delete_copy((select id from copy where source_url like '%third%'));
select t.fails($$select request_copy('https://fourth-site.com/')$$, 'daily-limit');
select t.is((select count(*)::int from copy), 2, 'Ann sees her two Preserves');
-- Pins: long notes are turned down.
select t.fails(format($$insert into copy_pin (copy_id, kind, body) values (%L, 'credit', repeat('x', 2001))$$, (select id from copy limit 1)), 'note-too-long');
insert into copy_pin (copy_id, kind, body) select id, 'credit', 'Ann' from copy limit 1;
reset role;

-- Bob sees none of Ann's, and queues one of his own after hers.
set role authenticated; select t.as_user('00000000-0000-0000-0000-00000000000b');
select t.is((select count(*)::int from copy), 0, 'Bob sees nothing of Ann''s');
select t.is((select count(*)::int from copy_pin), 0, 'nor her pins');
select request_copy('https://bobs-site.com/');
reset role;

-- Fair queue: Ann's first job, then Bob's (Ann already has one running), then Ann's second.
update copy_job set queued_at = queued_at + (case when url like '%bob%' then interval '2 seconds' when url like '%second%' then interval '1 second' else interval '0' end);
select t.is((select url from claim_copy_job('w1')), 'https://www.first-site.com/', 'first claim');
select t.is((select url from claim_copy_job('w1')), 'https://bobs-site.com/', 'second claim goes to the other studio');
select t.is((select url from claim_copy_job('w1')), 'https://second-site.co.uk/work?x=1', 'third claim');
select t.is((select count(*)::int from claim_copy_job('w1')), 0, 'nothing left');

-- Accept only during review; once accepted it can't be pointed at another version.
insert into copy_version (copy_id, version, verdict) select id, v, 'pass' from copy, generate_series(1, 2) v where source_url like '%first%';
update copy set status = 'review' where source_url like '%first%';
set role authenticated; select t.as_user('00000000-0000-0000-0000-00000000000a');
select approve_copy((select id from copy where source_url like '%first%'), 2);
select t.is((select status || ' v' || live_version from copy where source_url like '%first%'), 'ready v2', 'accepted');
select t.fails(format('select approve_copy(%L, 1)', (select id from copy where source_url like '%first%')), 'not-ready');
select t.fails(format('select refine_copy(%L)', (select id from copy where source_url like '%first%')), 'not-in-review');
select t.fails(format($$update copy set live_version = 1 where id = %L$$, (select id from copy where source_url like '%first%')), 'permission denied');
reset role;
-- Private review links (schema-review-links.sql). No secret yet: nothing to sign with, so no token.
set role authenticated; select t.as_user('00000000-0000-0000-0000-00000000000a');
select t.is(review_link((select id from copy where source_url like '%second%')), null::text, 'no token before the secret is set');
reset role;
create schema vault; create table vault.decrypted_secrets (name text, decrypted_secret text);
insert into vault.decrypted_secrets values ('review_link_secret', 'test-secret');
-- The signing matches the viewer's and the runner's (the same fixed example is in test-review-links.mjs).
select t.is(encode(hmac(convert_to('abcd1234.2000000000', 'utf8'), convert_to('test-secret', 'utf8'), 'sha256'), 'hex'),
  '86861552fd66e66dcb51ea4e4a8dea4ac86c7be192fe65d8104b1670929e29ff', 'fixed example');
set role authenticated; select t.as_user('00000000-0000-0000-0000-00000000000a');
select t.is(tok ~ '^\d{10}\.[0-9a-f]{64}$' and split_part(tok, '.', 1)::bigint between extract(epoch from now())::bigint + 11 * 3600 and extract(epoch from now())::bigint + 13 * 3600,
  true, 'a signed token good for about 12 hours') from (select review_link((select id from copy where source_url like '%second%')) tok) x;
select t.fails($$select decrypted_secret from vault.decrypted_secrets$$, 'permission denied');
select t.as_user('00000000-0000-0000-0000-00000000000b');
select t.fails(format('select review_link(%L)', (select id from copy where source_url like '%bob%') || 'x'), 'not-found');
reset role;
select t.fails(format($$set role authenticated; select t.as_user('00000000-0000-0000-0000-00000000000b'); select review_link(%L)$$, (select id from copy where source_url like '%second%')), 'not-found');
reset role;
set role anon;
select t.fails($$select review_link('abcd1234')$$, 'permission denied');
reset role;

-- Adobe Fonts connection (schema-adobe.sql). Vault stand-in: secrets with ids, and create_secret.
alter table vault.decrypted_secrets add column id uuid default gen_random_uuid();
create view vault.secrets as select * from vault.decrypted_secrets;
create function vault.create_secret(secret text, name text, description text) returns uuid language sql as $$
  insert into vault.decrypted_secrets (name, decrypted_secret) values (name, secret) returning id $$;
set role authenticated; select t.as_user('00000000-0000-0000-0000-00000000000a');
select t.fails($$select connect_adobe('not a key!')$$, 'not-an-adobe-key');
select connect_adobe('  abcdef0123456789abcdef0123456789abcdef01  ');
select t.is((select state from studio_adobe), 'checking', 'connecting starts with a check');
select t.fails($$select secret_id from studio_adobe$$, 'permission denied');
select t.fails($$select adobe_key(my_studio())$$, 'permission denied');
select t.fails($$select decrypted_secret from vault.decrypted_secrets$$, 'permission denied');
select set_adobe_accepted_too(true);
select t.is((select accepted_too from studio_adobe), true, 'the one question is recorded');
reset role;
select t.is(adobe_key(s.id), 'abcdef0123456789abcdef0123456789abcdef01', 'the key, trimmed, for the runner only')
  from studio s join studio_adobe a on a.studio_id = s.id;
select t.is((select count(*) from serving_outbox o join copy c on c.id = o.copy_id join studio_adobe a on a.studio_id = c.studio_id) > 0, true, 'connecting updates the studio''s Preserves');
set role authenticated; select t.as_user('00000000-0000-0000-0000-00000000000b');
select t.is((select count(*) from studio_adobe), 0::bigint, 'another studio sees nothing');
select t.fails($$select set_adobe_accepted_too(false)$$, 'not-connected');
select t.as_user('00000000-0000-0000-0000-00000000000a');
select connect_adobe('ffffffff0123456789abcdef0123456789abcdef');
reset role;
select t.is((select count(*) from vault.decrypted_secrets where name like 'adobe-fonts:%'), 1::bigint, 'a new key replaces the old one in the vault');
set role authenticated; select t.as_user('00000000-0000-0000-0000-00000000000a');
select disconnect_adobe();
select t.is((select state from studio_adobe), 'disconnected', 'disconnect');
reset role;
select t.is((select count(*) from vault.decrypted_secrets where name like 'adobe-fonts:%'), 0::bigint, 'disconnect deletes the key');
select t.is((select count(*) from studio_adobe_log), 5::bigint, 'every step is logged');
-- Review after a refinement (schema-refined-review.sql): an issue the person calls fixed doesn't ask for a refinement
-- and isn't sent to one.
update copy set status = 'review' where source_url like '%second%';
insert into copy_pin (copy_id, kind, body, meta, created_at) select id, 'issue', 'Slideshow stuck', '{"round_result":"still-different","outcome":"fixed"}', now() - interval '1 day'
  from copy where source_url like '%second%';
set role authenticated; select t.as_user('00000000-0000-0000-0000-00000000000a');
select t.fails(format('select refine_copy(%L)', (select id from copy where source_url like '%second%')), 'no-new-notes');
update copy_pin set meta = meta - 'outcome' where body = 'Slideshow stuck';
select refine_copy((select id from copy where source_url like '%second%'));
reset role;
select t.is((select jsonb_array_length(user_context) from copy_job j join copy c on c.id = j.copy_id where c.source_url like '%second%' order by attempt desc limit 1), 1, 'the open pin goes to the refinement');
-- Request Manual Review: only with an issue called not fixed; then Accept and Refine wait for our team, and the case
-- goes to the team's Airtable automation (a stand-in for pg_net records the call).
create schema if not exists net; create table net.calls (url text, body jsonb);
create function net.http_post(url text, body jsonb, headers jsonb, timeout_milliseconds int) returns bigint language sql as $$
  insert into net.calls values (url, body) returning 1::bigint $$;
insert into vault.decrypted_secrets values ('manual_review_hook', 'https://hooks.example/manual');
update copy set status = 'review' where source_url like '%second%';
insert into copy_version (copy_id, version, verdict) select id, 9, 'pass' from copy where source_url like '%second%';
set role authenticated; select t.as_user('00000000-0000-0000-0000-00000000000a');
select t.fails(format('select request_manual_review(%L)', (select id from copy where source_url like '%second%')), 'nothing-not-fixed');
update copy_pin set meta = meta || '{"outcome":"not-fixed"}' where body = 'Slideshow stuck';
select request_manual_review((select id from copy where source_url like '%second%'));
reset role;
select t.is((select manual_review_by from copy where source_url like '%second%'), '00000000-0000-0000-0000-00000000000a'::uuid, 'who asked is kept');
select t.is((select count(*) from net.calls where url = 'https://hooks.example/manual'), 1::bigint, 'the case is sent once');
select t.is((select body->>'requested_by' from net.calls), 'ann@example.com', 'with who asked');
select t.is((select body->>'issues' from net.calls), '- Their pin: Slideshow stuck', 'and the issues called not fixed');
select t.is((select (body->>'due_at')::timestamptz - (body->>'requested_at')::timestamptz from net.calls), interval '72 hours', 'update due in 72 hours');
select t.is((select manual_review_logged_at is not null from copy where source_url like '%second%'), true, 'the send is recorded');
set role authenticated; select t.as_user('00000000-0000-0000-0000-00000000000a');
select t.fails(format('select approve_copy(%L, 9)', (select id from copy where source_url like '%second%')), 'with-our-team');
select t.fails(format('select refine_copy(%L)', (select id from copy where source_url like '%second%')), 'with-our-team');
reset role;
set role authenticated; select t.as_user('00000000-0000-0000-0000-00000000000b');
select t.fails(format('select request_manual_review(%L)', (select id from copy where source_url like '%second%')), 'not-found');
reset role;
update copy set manual_review_at = null where source_url like '%second%';
set role authenticated; select t.as_user('00000000-0000-0000-0000-00000000000a');
select approve_copy((select id from copy where source_url like '%second%'), 9);
reset role;
-- Tour & Talent start switches (schema-tour-start.sql): only views switched on are kept; others can't change them.
set role authenticated; select t.as_user('00000000-0000-0000-0000-00000000000a');
select set_tour_start((select id from copy where source_url like '%second%'), '{"link":false,"phone":true,"desktop":true,"bogus":true}');
reset role;
select t.is((select tour_start from copy where source_url like '%second%'), '{"phone":true,"desktop":true}'::jsonb, 'start switches: only views switched on');
set role authenticated; select t.as_user('00000000-0000-0000-0000-00000000000a');
select set_tour_start((select id from copy where source_url like '%second%'), '{}');
reset role;
select t.is((select tour_start from copy where source_url like '%second%'), null::jsonb, 'start switches: all off is stored as nothing');
set role authenticated; select t.as_user('00000000-0000-0000-0000-00000000000b');
select t.fails(format('select set_tour_start(%L, %L)', (select id from copy where source_url like '%second%'), '{"link":true}'), 'not-found');
reset role;
-- AI-written Tour drafts (schema-tour-draft.sql): one ask per Preserve; members only; the runner claims it.
set role authenticated; select t.as_user('00000000-0000-0000-0000-00000000000b');
select t.fails(format('select request_tour_draft(%L, %L)', (select id from copy where source_url like '%second%'), 'notes'), 'not-found');
reset role;
set role authenticated; select t.as_user('00000000-0000-0000-0000-00000000000a');
select set_studio_voice('voice.md', '  We write short, warm sentences.  ');
select set_studio_voice('voice-v2.md', 'We write short, warm sentences. No exclamation marks.');
select t.fails('select set_studio_voice(''x.md'', ''   '')', 'empty-file');
select t.fails(format('select request_tour_draft(%L, %L, true, %L, %L, %L)', (select id from copy where source_url like '%second%'), '', '', 'b.pdf', encode('not a pdf', 'base64')), 'not-a-pdf');
select request_tour_draft((select id from copy where source_url like '%second%'), '  https://example.com/case-study  ', true, 'Brief: win back regulars.', 'brief.md');
select t.is((select file_name from studio_voice), 'voice-v2.md', 'voice: a new upload replaces the saved one');
select t.fails(format('select request_tour_draft(%L, %L)', (select id from copy where source_url like '%second%'), ''), 'already-drafted');
select t.fails(format('insert into tour_draft (copy_id) values (%L)', (select id from copy where source_url like '%first%')), 'permission denied');
select t.is((select count(*) from tour_draft), 1::bigint, 'tour draft: the owner can see their ask');
reset role;
select t.is((select source from tour_draft), 'https://example.com/case-study', 'tour draft: the box is kept, trimmed');
select t.is((select voice from tour_draft), 'We write short, warm sentences. No exclamation marks.', 'tour draft: the saved voice is copied into the ask');
select t.is((select brief from tour_draft), 'Brief: win back regulars.', 'tour draft: the brief is kept');
select t.is((select count(*) from serving_outbox where copy_id = (select id from copy where source_url like '%second%')), 1::bigint, 'tour draft: the ask wakes the runner');
select t.is((select copy_id from claim_tour_draft('w1', 600)), (select id from copy where source_url like '%second%'), 'tour draft: the runner claims it');
select t.is((select count(*) from claim_tour_draft('w2', 600)), 0::bigint, 'tour draft: not claimed twice');
update tour_draft set lease_until = now() - interval '1 second';
select t.is((select tries from claim_tour_draft('w2', 600)), 2, 'tour draft: a lapsed lease is claimed again');
update tour_draft set lease_until = now() - interval '1 second', tries = 3;
select t.is((select count(*) from claim_tour_draft('w3', 600)), 0::bigint, 'tour draft: not after three tries');
select t.is((select state from tour_draft), 'failed', 'tour draft: three lapsed tries fail it');
insert into copy_pin (copy_id, kind, body, meta) values ((select id from copy where source_url like '%second%'), 'tour-draft', 'intro', '{"intro":true}');
select t.is((select count(*) from copy_pin where kind = 'tour-draft'), 1::bigint, 'tour draft: suggestions are a pin kind');
-- Leaving an inner page out (schema-inner-pages.sql): members only, in review only, never the home page, undoable.
update copy set status = 'review' where source_url like '%second%';
insert into copy_page (copy_id, page_id, path, source_url) select id, 'ab12', 'about', 'https://second-site.co.uk/about' from copy where source_url like '%second%';
set role authenticated; select t.as_user('00000000-0000-0000-0000-00000000000b');
select t.fails(format('select set_page_left_out(%L, %L, true)', (select id from copy where source_url like '%second%'), 'ab12'), 'not-found');
reset role;
set role authenticated; select t.as_user('00000000-0000-0000-0000-00000000000a');
select set_page_left_out((select id from copy where source_url like '%second%'), 'ab12', true);
select t.is((select left_out_at is not null from copy_page where page_id = 'ab12'), true, 'inner page: left out');
select t.fails(format('select set_page_left_out(%L, %L, true)', (select id from copy where source_url like '%second%'), (select page_id from copy_page p join copy c on c.id = p.copy_id where c.source_url like '%second%' and p.path = '')), 'not-found');
select t.fails(format($$update copy_page set left_out_at = null where page_id = 'ab12'$$), 'permission denied');
select set_page_left_out((select id from copy where source_url like '%second%'), 'ab12', false);
select t.is((select left_out_at from copy_page where page_id = 'ab12'), null::timestamptz, 'inner page: put back');
reset role;
-- A refinement sends each issue with its page, and none from a page left out.
insert into copy_pin (copy_id, kind, body, created_at) select id, 'issue', 'Home pin', now() + interval '1 hour' from copy where source_url like '%second%';
insert into copy_pin (copy_id, page_id, kind, body, created_at) select id, 'ab12', 'issue', 'About pin', now() + interval '1 hour' from copy where source_url like '%second%';
set role authenticated; select t.as_user('00000000-0000-0000-0000-00000000000a');
select set_page_left_out((select id from copy where source_url like '%second%'), 'ab12', true);
select refine_copy((select id from copy where source_url like '%second%'));
reset role;
select t.is((select count(*) from copy_job j, jsonb_array_elements(j.user_context) e where j.copy_id = (select id from copy where source_url like '%second%') and j.attempt = (select max(attempt) from copy_job where copy_id = j.copy_id) and e->>'body' = 'About pin'), 0::bigint, 'refinement: nothing from a page left out');
select t.is((select e->>'page' from copy_job j, jsonb_array_elements(j.user_context) e where j.copy_id = (select id from copy where source_url like '%second%') and j.attempt = (select max(attempt) from copy_job where copy_id = j.copy_id) and e->>'body' = 'Home pin'), '', 'refinement: each issue says its page');
update copy set status = 'ready' where source_url like '%second%';
set role authenticated; select t.as_user('00000000-0000-0000-0000-00000000000a');
select t.fails(format('select set_page_left_out(%L, %L, true)', (select id from copy where source_url like '%second%'), 'ab12'), 'not-in-review');
reset role;
-- Choosing inner pages at "Create Preserve" (schema-inner-pages.sql): only as many as the plan allows (none until
-- pricing turns it on), only the same site, only addresses we can serve; repeats and the page itself are skipped.
set role authenticated; select t.as_user('00000000-0000-0000-0000-00000000000b');
select t.fails($$select request_copy_pages('https://www.bobs-site.com/', array['https://bobs-site.com/about'])$$, 'page-limit');
reset role;
update studio set page_limit = 3 where id = (select studio_id from studio_member where person_id = '00000000-0000-0000-0000-00000000000b');
set role authenticated; select t.as_user('00000000-0000-0000-0000-00000000000b');
select t.fails($$select request_copy_pages('https://www.bobs-site.com/', array['https://other-site.com/about'])$$, 'bad-page');
select t.fails($$select request_copy_pages('https://www.bobs-site.com/', array['https://bobs-site.com/About%20Us'])$$, 'bad-page');
select t.fails($$select request_copy_pages('https://www.bobs-site.com/', array['https://bobs-site.com/x/b', 'https://bobs-site.com/f', 'https://bobs-site.com/d', 'https://bobs-site.com/e'])$$, 'page-limit');
select request_copy_pages('https://www.bobs-site.com/', array['https://bobs-site.com/about/', 'https://www.bobs-site.com/work/kosa', 'https://bobs-site.com/about', 'https://bobs-site.com/']);
reset role;
select t.is((select string_agg(path || ':' || sort, ',' order by sort) from copy_page where copy_id = (select id from copy where source_url = 'https://www.bobs-site.com/')), ':0,about:1,work/kosa:2', 'page picker: the chosen pages, in order, once each');
select t.is((select page_count from copy where source_url = 'https://www.bobs-site.com/'), 3, 'page picker: the Preserve counts its pages');
select t.is((select count(*) from copy_job j join copy c on c.id = j.copy_id where c.source_url = 'https://www.bobs-site.com/'), 1::bigint, 'page picker: one job for all the pages');
-- A new Preserve's link name comes from its page title once the first capture sets it (schema-title-names.sql).
select t.is(title_slug('Home | Bob’s Café & Co'), 'bob-s-cafe-and-co', 'title name: generic first part skipped, accents and & spelled out');
select t.is(title_slug('Home'), null::text, 'title name: a generic title gives nothing');
update copy set title = 'Home | Bob’s Café & Co' where source_url = 'https://www.bobs-site.com/';
select t.is((select name from copy_name n join copy c on c.id = n.copy_id where c.source_url = 'https://www.bobs-site.com/' and is_current), 'bob-s-cafe-and-co', 'title name: renamed from the title');
select t.is((select count(*) from copy_name n join copy c on c.id = n.copy_id where c.source_url = 'https://www.bobs-site.com/'), 2::bigint, 'title name: the first name still redirects');
update copy set title = null where source_url = 'https://www.bobs-site.com/';
update copy set title = 'Something else' where source_url = 'https://www.bobs-site.com/';
select t.is((select name from copy_name n join copy c on c.id = n.copy_id where c.source_url = 'https://www.bobs-site.com/' and is_current), 'bob-s-cafe-and-co', 'title name: only the first automatic name is replaced');
update copy set title = 'Home' where source_url = 'https://second-site.co.uk/work?x=1' and title is null;
select t.is((select name from copy_name n join copy c on c.id = n.copy_id where c.source_url = 'https://second-site.co.uk/work?x=1' and is_current), 'second', 'title name: a generic title keeps the address name');
-- The studio's brand (schema-brand.sql): one record per studio, members only, colors and shape checked, and a change
-- queues every one of the studio's Preserves so the runner publishes it.
set role authenticated; select t.as_user('00000000-0000-0000-0000-00000000000a');
select t.fails($$select set_studio_brand(true, 'white', '#000000', '#ff6600', '#ffffff', 'pill')$$, 'bad-color');
select t.fails($$select set_studio_brand(true, '#FFFFFF', '#000000', '#ff6600', '#ffffff', 'blob')$$, 'bad-shape');
select t.fails($$insert into studio_brand (studio_id) values (my_studio())$$, 'permission denied');
reset role;
delete from serving_outbox;
set role authenticated; select t.as_user('00000000-0000-0000-0000-00000000000a');
select t.fails($$select apply_studio_brand(true)$$, 'no-brand');
select set_studio_brand(true, ' #FFF8F0 ', '#2b2118', '#E8622C', '#ffffff', 'rounded');
select t.is((select panel || accent || shape || is_on::text || (applied is null)::text from studio_brand), '#fff8f0#e8622croundedfalsetrue', 'brand: saved, colors in lower case, not applied');
reset role;
select t.is((select count(*) from serving_outbox), 0::bigint, 'brand: saving alone queues nothing (schema-brand-apply.sql)');
set role authenticated; select t.as_user('00000000-0000-0000-0000-00000000000a');
select apply_studio_brand(true);
select t.is((select (applied->>'accent') || (applied->>'shape') || is_on::text from studio_brand), '#e8622croundedtrue', 'brand: applied');
select set_studio_brand(false, '#000000', '#ffffff', '#E8622C', '#ffffff', 'pill');
select t.is((select (applied->>'panel') || ' ' || panel from studio_brand), '#fff8f0 #000000', 'brand: later picks wait for the next Apply');
select set_studio_brand(false, '#FFF8F0', '#2b2118', '#E8622C', '#ffffff', 'rounded');
reset role;
select t.is((select count(*) from serving_outbox o join copy c on c.id = o.copy_id join studio_brand b on b.studio_id = c.studio_id) > 0, true, 'brand: applying queues the studio''s Preserves');
set role authenticated; select t.as_user('00000000-0000-0000-0000-00000000000b');
select t.is((select count(*) from studio_brand), 0::bigint, 'brand: another studio can''t read it');
reset role;
-- Brand fonts (schema-brand-fonts.sql): free, substitute, Adobe (only with a connection) or the studio's own files (only
-- with its word that it may use them, recorded with who and when).
set role authenticated; select t.as_user('00000000-0000-0000-0000-00000000000a');
select t.fails($$select set_studio_brand_fonts('{"use":"adobe","family":"proxima-nova"}', null)$$, 'adobe-not-connected');
select t.fails($$select set_studio_brand_fonts('{"use":"upload","family":"Sailec","files":[{"url":"https://studio.com/f.woff2","weight":"400","style":"normal"}]}', null)$$, 'font-rights');
select t.fails($$select set_studio_brand_fonts('{"use":"upload","family":"Sailec","rights":true,"files":[{"url":"javascript:x","weight":"400","style":"normal"}]}', null)$$, 'bad-font');
select t.fails($$select set_studio_brand_fonts('{"use":"free","family":"<b>"}', null)$$, 'bad-font');
select t.fails($$select set_studio_brand_fonts('{"use":"magic","family":"Inter"}', null)$$, 'bad-font');
reset role;
delete from serving_outbox;
set role authenticated; select t.as_user('00000000-0000-0000-0000-00000000000a');
select set_studio_brand_fonts('{"use":"substitute","family":"Inter","of":"Sailec","extra":1}', '{"use":"upload","family":"Sailec","rights":true,"files":[{"url":"https://studio.com/s.woff2","weight":"400","style":"normal"}]}');
select t.is((select fonts->'heading'->>'use' || ' ' || (fonts->'heading' ? 'extra')::text || ' ' || (fonts->'body'->>'rights_by') from studio_brand), 'substitute false 00000000-0000-0000-0000-00000000000a', 'brand fonts: saved, rights recorded with who');
select t.is((select panel from studio_brand), '#fff8f0', 'brand fonts: colors kept');
reset role;
select t.is((select count(*) from serving_outbox), 0::bigint, 'brand fonts: saving alone queues nothing');
set role authenticated; select t.as_user('00000000-0000-0000-0000-00000000000a');
select apply_studio_brand(true);
select t.is((select applied->'fonts'->'heading'->>'family' from studio_brand), 'Inter', 'brand fonts: applied with the colors');
select set_studio_brand_fonts(null, null);
select t.is((select fonts::text || ' ' || (applied->'fonts'->'heading'->>'family') from studio_brand), '{} Inter', 'brand fonts: back to standard, applied fonts wait for the next Apply');
reset role;
select t.is((select count(*) from serving_outbox o join copy c on c.id = o.copy_id join studio_brand b on b.studio_id = c.studio_id) > 0, true, 'brand fonts: applying queues the studio''s Preserves');
delete from serving_outbox;
set role authenticated; select t.as_user('00000000-0000-0000-0000-00000000000a');
select apply_studio_brand(false);
select t.is((select (applied is null)::text || is_on::text || panel from studio_brand), 'truefalse#fff8f0', 'brand: default styling applied, picks kept');
reset role;
select t.is((select count(*) from serving_outbox) > 0, true, 'brand: default styling queues the studio''s Preserves');
-- The studio's default embed frame (schema-embed-default.sql): checked values, one row per studio, members read their own.
set role authenticated; select t.as_user('00000000-0000-0000-0000-00000000000a');
select t.fails($$select set_studio_embed('laptop', '#1d1a24', 'subtle')$$, 'bad-frame');
select t.fails($$select set_studio_embed('line', 'red', 'subtle')$$, 'bad-frame');
select set_studio_embed('line', 'brand', 'square');
select set_studio_embed('line', '#6B4E7D', 'subtle');
select t.is((select kind || ' ' || color || ' ' || corners from studio_embed), 'line #6b4e7d subtle', 'embed frame: saved, one row');
set role authenticated; select t.as_user('00000000-0000-0000-0000-00000000000b');
select t.is((select count(*) from studio_embed), 0::bigint, 'embed frame: another studio can''t read it');
reset role;
-- The brand icon on the Tour pill (schema-brand-icon.sql): web addresses only, carried by Apply, cleared with ''.
set role authenticated; select t.as_user('00000000-0000-0000-0000-00000000000a');
select t.fails($$select set_studio_brand_icon('javascript:alert(1)')$$, 'bad-url');
select set_studio_brand_icon('https://studio.com/favicon.png');
select t.is((select icon || ' ' || coalesce(applied->>'icon', '-') from studio_brand), 'https://studio.com/favicon.png -', 'brand icon: saved, not shown until applied');
select apply_studio_brand(true);
select t.is((select applied->>'icon' from studio_brand), 'https://studio.com/favicon.png', 'brand icon: applied with the brand');
select set_studio_brand_icon('');
select apply_studio_brand(true);
select t.is((select (icon is null)::text || (applied ? 'icon')::text from studio_brand), 'truefalse', 'brand icon: taken away');
select apply_studio_brand(false);
set role authenticated; select t.as_user('00000000-0000-0000-0000-00000000000b');
select t.fails($$select set_studio_brand_icon('https://studio.com/favicon.png')$$, 'no-brand');
reset role;
-- The studio's Tour CTA (schema-tour-button.sql, schema-brand-apply.sql): saved as typed, checked and shown only when
-- applied (web addresses only, text defaults), only applying or clearing queues the studio's Preserves.
delete from serving_outbox;
set role authenticated; select t.as_user('00000000-0000-0000-0000-00000000000a');
select t.fails($$select apply_studio_cta()$$, 'no-link');
select set_studio_cta('Book a call', 'mailto:hi@studio.com');
select t.fails($$select apply_studio_cta()$$, 'bad-url');
select set_studio_cta('  ', 'https://studio.com/contact');
select t.is((select '[' || label || '] ' || url || ' ' || (applied is null)::text from studio_cta), '[] https://studio.com/contact true', 'studio CTA: saved as typed, not applied');
reset role;
select t.is((select count(*) from serving_outbox), 0::bigint, 'studio CTA: saving alone queues nothing');
set role authenticated; select t.as_user('00000000-0000-0000-0000-00000000000a');
select apply_studio_cta();
select t.is((select (applied->>'label') || ' ' || (applied->>'url') from studio_cta), 'Get in touch https://studio.com/contact', 'studio CTA: applied, text defaults');
select set_studio_cta('Book a call', '');
select t.is((select (applied->>'url') || ' [' || url || ']' from studio_cta), 'https://studio.com/contact []', 'studio CTA: an emptied link waits; the applied one stays');
reset role;
select t.is((select count(*) from serving_outbox o join copy c on c.id = o.copy_id join studio_cta s on s.studio_id = c.studio_id) > 0, true, 'studio CTA: applying queues the studio''s Preserves');
set role authenticated; select t.as_user('00000000-0000-0000-0000-00000000000b');
select t.is((select count(*) from studio_cta), 0::bigint, 'studio CTA: another studio can''t read it');
reset role;
delete from serving_outbox;
set role authenticated; select t.as_user('00000000-0000-0000-0000-00000000000a');
select clear_studio_cta();
select t.is((select count(*) from studio_cta), 0::bigint, 'studio CTA: Clear takes it away');
reset role;
select t.is((select count(*) from serving_outbox) > 0, true, 'studio CTA: clearing queues the studio''s Preserves');
-- One CTA per studio (schema-cta-global.sql): a studio with Preserve-level CTAs and no studio CTA gets its newest one,
-- applied, and those Preserves are published again.
delete from serving_outbox;
insert into copy_pin (copy_id, kind, body, meta, created_at) select id, 'credit', 'Old one', '{"type":"cta","url":"https://studio.com/old"}', now() - interval '2 days' from copy limit 1;
insert into copy_pin (copy_id, kind, body, meta, created_at) select id, 'credit', '', '{"type":"cta","url":"https://studio.com/new"}', now() - interval '1 day' from copy limit 1;
\ir schema-cta-global.sql
select t.is((select '[' || label || '] ' || (applied->>'label') || ' ' || (applied->>'url') from studio_cta where studio_id = (select studio_id from copy limit 1)), '[] Get in touch https://studio.com/new', 'one CTA: newest Preserve-level CTA becomes the studio''s, applied');
select t.is((select count(*) from serving_outbox where copy_id = (select id from copy limit 1)), 1::bigint, 'one CTA: that Preserve is published again');
\ir schema-cta-global.sql
select t.is((select count(*) from studio_cta where studio_id = (select studio_id from copy limit 1)), 1::bigint, 'one CTA: running it again changes nothing');
delete from studio_cta; delete from copy_pin where meta->>'type' = 'cta'; delete from serving_outbox;
-- The brand reader (schema-brand-audit.sql): public web addresses only, one ask at a time, members read their own, and
-- the runner claims each ask once.
set role authenticated; select t.as_user('00000000-0000-0000-0000-00000000000a');
select t.fails($$select request_brand_audit('ftp://studio.com')$$, 'bad-url');
select t.fails($$select request_brand_audit('http://localhost:8080')$$, 'bad-url');
select t.fails($$select request_brand_audit('http://10.0.0.5/')$$, 'bad-url');
select t.fails($$select request_brand_audit('intranet')$$, 'bad-url');
select request_brand_audit(' studio.com/about ');
select t.is((select url || ' ' || state from brand_audit), 'https://studio.com/about queued', 'brand reader: asked, address completed');
select t.fails($$select request_brand_audit('studio.com')$$, 'busy');
select t.fails($$insert into brand_audit (studio_id, url) values (my_studio(), 'https://x.com')$$, 'permission denied');
reset role;
select t.is((select url from claim_brand_audit('w1', 120)), 'https://studio.com/about', 'brand reader: the runner claims it');
select t.is((select count(*) from claim_brand_audit('w2', 120)), 0::bigint, 'brand reader: not claimed twice');
update brand_audit set state = 'done', result = '{"ok":true}', worker_id = null, lease_until = null;
set role authenticated; select t.as_user('00000000-0000-0000-0000-00000000000b');
select t.is((select count(*) from brand_audit), 0::bigint, 'brand reader: another studio can''t read it');
reset role;
set role authenticated; select t.as_user('00000000-0000-0000-0000-00000000000a');
select request_brand_audit('https://www.studio.com');
select t.is((select state || ' ' || asks_today || ' ' || (result is null)::text from brand_audit), 'queued 2 true', 'brand reader: asking again replaces the last answer');
reset role;
update brand_audit set asks_today = 30, state = 'done';
set role authenticated; select t.as_user('00000000-0000-0000-0000-00000000000a');
select t.fails($$select request_brand_audit('studio.com')$$, 'too-many');
reset role;
-- Starting with just an email (schema-email-start.sql).
update email_settings set per_ip_day = 2; alter table studio alter column page_limit set default 5;
set role anon;
select t.fails($$select start_by_email('new@designer.co', 'https://email-site.com/', '{}', 'ip1')$$, 'permission denied');
reset role;
set role preserve_runner;
select t.fails($$select start_by_email('not an email', 'https://email-site.com/', '{}', 'ip1')$$, 'bad-email');
select t.fails($$select start_by_email('x@printer.local', 'https://email-site.com/', '{}', 'ip1')$$, 'bad-email');
select t.fails($$select start_by_email('new@designer.co', 'http://localhost/', '{}', 'ip1')$$, 'bad-url');
create temp table st1 as select start_by_email(' New@Designer.co ', 'https://email-site.com/', array['https://email-site.com/about'], 'ip1') r;
reset role;
grant select on st1 to public;
select t.is((select pending_email from studio s join copy c on c.studio_id = s.id where c.id = (select r->>'copy' from st1)), 'new@designer.co', 'email start: a guest studio holds it');
select t.is((select page_count from copy where id = (select r->>'copy' from st1)), 2, 'email start: inner pages kept');
select t.is((select count(*) from copy_job where copy_id = (select r->>'copy' from st1)), 1::bigint, 'email start: the job is queued at once');
set role preserve_runner;
-- One at a time for an address, and the network address cap.
select t.fails($$select start_by_email('new@designer.co', 'https://email-site-2.com/', '{}', 'ip9')$$, 'email-busy');
select start_by_email('other@designer.co', 'https://email-site-2.com/', '{}', 'ip1');
select t.fails($$select start_by_email('third@designer.co', 'https://email-site-3.com/', '{}', 'ip1')$$, 'ip-limit');
reset role;
-- An address that has an account starts in that account's studio.
set role preserve_runner;
create temp table st2 as select start_by_email('bob@example.com', 'https://bob-email-site.com/', '{}', 'ip2') r;
reset role;
grant select on st2 to public;
select t.is((select studio_id from copy where id = (select r->>'copy' from st2)), (select studio_id from studio_member m join person p on p.id = m.person_id where p.email = 'bob@example.com'), 'email start: existing account gets it');
-- The waiting page, by token only.
set role anon;
select t.is((select start_status((select r->>'token' from st1)) ->> 'email'), 'new@designer.co', 'waiting page: the address');
select t.is((select start_status((select r->>'token' from st1)) -> 'job' ->> 'state'), 'queued', 'waiting page: progress');
select t.fails($$select start_status('nope')$$, 'not-found');
select t.fails($$select * from email_start$$, 'permission denied');
-- Wrong address: change it; the guest studio follows.
select change_start_email((select r->>'token' from st1), 'new2@designer.co');
reset role;
select t.is((select pending_email from studio s join copy c on c.studio_id = s.id where c.id = (select r->>'copy' from st1)), 'new2@designer.co', 'changed address: new guest studio');
select t.is((select count(*) from studio where pending_email = 'new@designer.co'), 0::bigint, 'changed address: the empty guest studio goes');
-- Nothing to send until the ready email is turned on; then the first review sends once.
update copy set status = 'review' where id = (select r->>'copy' from st1);
select t.is((select count(*) from ready_email_outbox()), 0::bigint, 'ready email: off by default');
update email_settings set ready_emails_from = now() - interval '1 hour';
select t.is((select email || ' ' || needs_account from ready_email_outbox()), 'new2@designer.co true', 'ready email: guest needs an account first');
select t.is((select count(*) from ready_email_outbox() where email like '%example.com'), 0::bigint, 'ready email: test accounts skipped');
-- First sign-in with that address: the guest studio becomes theirs.
insert into auth.users (id, email, raw_user_meta_data) values ('00000000-0000-0000-0000-0000000000e1', 'new2@designer.co', '{"name":"Nia"}');
select t.is((select s.pending_email is null and s.name = 'Nia''s studio' from studio s join copy c on c.studio_id = s.id where c.id = (select r->>'copy' from st1)), true, 'sign-in adopts the guest studio');
select t.is((select count(*) from studio_member where person_id = '00000000-0000-0000-0000-0000000000e1'), 1::bigint, 'one studio for the new person');
select t.is((select email || ' ' || needs_account from ready_email_outbox() where copy_id = (select r->>'copy' from st1)), 'new2@designer.co false', 'ready email: now to the account');
select mark_ready_emailed((select r->>'copy' from st1));
select t.is((select count(*) from ready_email_outbox() where copy_id = (select r->>'copy' from st1)), 0::bigint, 'ready email: sent once');
set role anon;
select t.fails($$select change_start_email((select r->>'token' from st1), 'x@designer.co')$$, 'already-sent');
reset role;
update email_settings set paused = true;
set role preserve_runner;
select t.fails($$select start_by_email('z@designer.co', 'https://email-site-9.com/', '{}', 'ip7')$$, 'starts-paused');
reset role;
-- An email for each refinement that finishes (schema-refine-email.sql): off until turned on, the newest round only,
-- once, never while our team has the Preserve.
insert into copy_job (copy_id, attempt, url, state, version, finished_at) values
  ((select r->>'copy' from st1), 2, 'https://x.com/', 'needs-review', 2, now() - interval '5 minutes');
select t.is((select count(*) from refine_email_outbox()), 0::bigint, 'refine email: off by default');
update email_settings set refine_emails_from = now() - interval '1 hour';
select t.is((select kind || ' ' || round || ' ' || email from refine_email_outbox()), 'ready 1 new2@designer.co', 'refine email: round 1 ready');
update copy set manual_review_at = now() where id = (select r->>'copy' from st1);
select t.is((select count(*) from refine_email_outbox()), 0::bigint, 'refine email: not while our team has it');
update copy set manual_review_at = null where id = (select r->>'copy' from st1);
select mark_refine_emailed((select job_id from refine_email_outbox()));
select t.is((select count(*) from refine_email_outbox()), 0::bigint, 'refine email: sent once');
insert into copy_job (copy_id, attempt, url, state, version, finished_at) values
  ((select r->>'copy' from st1), 3, 'https://x.com/', 'failed', 3, now() - interval '1 minute');
select t.is((select kind || ' ' || round from refine_email_outbox()), 'failed 2', 'refine email: a round that stopped');
update email_settings set refine_emails_from = null;
-- Handing a manual review back (schema-handback-email.sql): one call clears it and queues the email, which is off until
-- turned on, goes once, and only for the latest hand-back.
select t.fails($$select hand_back_manual_review((select r->>'copy' from st1), '[{"issue":"x","change":"y"}]')$$, 'not-with-our-team');
update copy set manual_review_at = now() where id = (select r->>'copy' from st1);
select t.fails($$select hand_back_manual_review((select r->>'copy' from st1), '[]')$$, 'notes-needed');
select t.fails($$select hand_back_manual_review((select r->>'copy' from st1), '[{"issue":"x"}]')$$, 'each-note-needs-issue-and-change');
select hand_back_manual_review((select r->>'copy' from st1), '[{"issue":"Menu","change":"It opens again"}]', 'The map is a still picture.');
select t.is((select manual_review_at is null from copy where id = (select r->>'copy' from st1)), true, 'hand-back: clears the manual review');
set role preserve_runner;
select t.is((select count(*) from handback_email_outbox()), 0::bigint, 'hand-back email: off by default');
reset role;
update email_settings set handback_emails_from = now() - interval '1 hour';
set role preserve_runner;
select t.is((select email || ' ' || (notes->0->>'change') || ' ' || unfixed from handback_email_outbox()), 'new2@designer.co It opens again The map is a still picture.', 'hand-back email: queued');
select mark_handback_emailed((select handback_id from handback_email_outbox()));
select t.is((select count(*) from handback_email_outbox()), 0::bigint, 'hand-back email: sent once');
select t.fails($$select hand_back_manual_review('x', '[]')$$, 'permission denied');
reset role;
set role authenticated;
select t.fails($$select * from handback_email_outbox()$$, 'permission denied');
reset role;
update email_settings set handback_emails_from = null;
-- Several Preserves made together (schema-ready-batch.sql): one email once none is still being made, or once the one
-- being made has taken longer than the wait; failures named only once failure emails are on.
insert into copy (id, studio_id, source_url, status) select 'batch001', studio_id, 'https://b1.com/', 'review' from copy where id = (select r->>'copy' from st1);
insert into copy (id, studio_id, source_url, status) select 'batch002', studio_id, 'https://b2.com/', 'processing' from copy where id = (select r->>'copy' from st1);
insert into copy (id, studio_id, source_url, status) select 'batch003', studio_id, 'https://b3.com/', 'failed' from copy where id = (select r->>'copy' from st1);
select t.is((select count(*) from ready_email_outbox() where copy_id like 'batch%'), 0::bigint, 'batch: waits while another is being made');
update email_settings set ready_emails_from = now() - interval '1 day';
update copy set created_at = now() - interval '3 hours' where id = 'batch002';
select t.is((select string_agg(copy_id || ':' || kind, ' ' order by copy_id) from ready_email_outbox() where copy_id like 'batch%'), 'batch001:ready batch002:making', 'batch: a stuck one stops holding the rest; failures off');
update email_settings set failed_emails_from = now() - interval '1 day';
update copy set created_at = now() where id = 'batch003';
select t.is((select string_agg(copy_id || ':' || kind, ' ' order by copy_id) from ready_email_outbox() where copy_id like 'batch%'), 'batch001:ready batch002:making batch003:failed', 'batch: failures named');
select mark_ready_emailed('batch001', now()); select mark_failed_emailed('batch003', now());
select t.is((select count(*) from ready_email_outbox() where copy_id like 'batch%'), 0::bigint, 'batch: sent once');
update email_settings set failed_emails_from = null;
update email_settings set paused = false, ready_emails_from = null;

-- The free Portfolio Audit (schema-portfolio-audit.sql): caps, reuse, the daily total, claim, review and the report.
set role preserve_runner;
create temp table pa1 as select request_portfolio_audit('Dee@Studio.co', 'www.dee-studio.com/work/', 'ipA', '{"from":"/audit"}') as r;
select t.is((select r->>'state' from pa1), 'queued', 'audit: first request queued');
select t.fails($$select request_portfolio_audit('dee@studio.co', 'https://other.com/', 'ipB')$$, 'email-limit');
select t.fails($$select request_portfolio_audit('x@studio.co', 'http://localhost/', 'ipB')$$, 'bad-url');
select t.fails($$select request_portfolio_audit('x@studio.co', 'https://10.0.0.1/', 'ipB')$$, 'bad-url');
select t.fails($$select request_portfolio_audit('x@studio.co', 'https://a.com:8080/', 'ipB')$$, 'bad-url');
select t.fails($$select request_portfolio_audit('x@studio.co', 'https://user@a.com/', 'ipB')$$, 'bad-url');
select request_portfolio_audit('p1@studio.co', 'https://p1.com/', 'ipC');
select request_portfolio_audit('p2@studio.co', 'https://p2.com/', 'ipC');
select request_portfolio_audit('p3@studio.co', 'https://p3.com/', 'ipC');
select t.fails($$select request_portfolio_audit('p4@studio.co', 'https://p4.com/', 'ipC')$$, 'ip-limit');
reset role;
update audit_settings set per_day = 4;
set role preserve_runner;
select t.is((select request_portfolio_audit('w@studio.co', 'https://w.com/', 'ipD')->>'state'), 'waiting', 'audit: past the daily total, it waits');
create temp table pc as select * from claim_portfolio_audit('w1', 900);
select t.is((select portfolio from pc), 'https://www.dee-studio.com/work/', 'audit: oldest queued first');
select t.is((select count(*) from claim_portfolio_audit('w1', 900) c where c.portfolio = 'https://w.com/'), 0::bigint, 'audit: a waiting one is not taken while the day is full');
reset role;
update portfolio_audit set state = 'review', finished_at = now(), result = '{"projects":[{"client":"A"}]}', counts = '{"intact":1}' where id = (select id from pc);
set role preserve_runner;
select t.is((select count(*) from portfolio_audit_outbox()), 0::bigint, 'audit: a report waiting for review is not sent');
select t.is((select request_portfolio_audit('Eve@studio.co', 'https://dee-studio.com/work', 'ipE')->>'reused'), 'true', 'audit: same portfolio this week is reused');
select approve_portfolio_audit((select id from pc));
select t.is((select count(*) from portfolio_audit_outbox() where id = (select id from pc)), 0::bigint, 'audit: results emails off by default');
reset role;
update audit_settings set emails_from = now() - interval '1 hour';
set role preserve_runner;
select t.is((select count(*) from portfolio_audit_outbox() where id = (select id from pc)), 1::bigint, 'audit: approved report is ready to send');
select mark_portfolio_audit_sent((select id from pc));
reset role;
select secret as pa_secret from portfolio_audit where id = (select id from pc) \gset
set role anon;
select t.is(portfolio_audit_report(:'pa_secret')->'projects'->0->>'client', 'A', 'audit: report page by its secret');
select t.is(portfolio_audit_report('nope'), null::jsonb, 'audit: unknown secret shows nothing');
select t.is(portfolio_audit_report(:'pa_secret')->>'inBeta', 'false', 'audit: report says whether the designer is in the beta');
select t.fails($$select request_portfolio_audit('q@studio.co', 'https://q.com/', null)$$, 'permission denied');
reset role;
update audit_settings set per_day = 100;
-- The audit's one Preserve: the first Squarespace site still as built, in a guest studio for the email.
insert into portfolio_audit (email, portfolio, portfolio_key, state, finished_at, approved_at, counts, result) values ('pres@studio.co', 'https://pres.studio/', 'pres.studio/', 'ready', now(), now(), '{"intact":2}',
  '{"projects":[{"client":"W","platform":"Webflow","category":"intact","liveUrl":"https://w-client.com/"},{"client":"S","platform":"Squarespace","category":"small_changes","liveUrl":"https://s-client.com/"},{"client":"T","platform":"Squarespace","category":"intact","liveUrl":"https://t-client.com/"}]}');
create temp table pp as select id from portfolio_audit where email = 'pres@studio.co';
grant select on pp to preserve_runner;
set role preserve_runner;
select make_audit_preserve((select id from pp)) as pp_copy \gset
select t.is((select make_audit_preserve((select id from pp))), :'pp_copy', 'audit Preserve: made once');
reset role;
select t.is((select source_url from copy where id = :'pp_copy'), 'https://t-client.com/', 'audit Preserve: the site still as built, before one with small changes');
select t.is((select s.pending_email || ' ' || (c.ready_emailed_at is not null) from portfolio_audit a join copy c on c.id = a.preserve_copy join studio s on s.id = c.studio_id where a.id = (select id from pp)),
  'pres@studio.co true', 'audit Preserve: in a guest studio for the email, no separate ready email');
set role preserve_runner;
select t.is((select count(*) from portfolio_audit_outbox() where id = (select id from pp)), 0::bigint, 'audit Preserve: the email waits while it is being made');
reset role;
update copy set status = 'review' where id = (select preserve_copy from portfolio_audit where id = (select id from pp));
set role preserve_runner;
select t.is((select preserve_copy is not null and needs_account and other_platform = 1 from portfolio_audit_outbox() where id = (select id from pp)), true, 'audit Preserve: ready to accept, in the email');
-- Jeremy's review step.
reset role;
update portfolio_audit set state = 'review', approved_at = null where id = (select id from pp);
set role preserve_runner;
select t.is((select preserve_status from audit_review_outbox() where id = (select id from pp)), 'review', 'review: the audit and its Preserve go to Jeremy');
select t.is((select count(*) from portfolio_audit_outbox() where id = (select id from pp)), 0::bigint, 'review: nothing sent before he chooses');
select t.is(audit_for_review((select id from pp))->'preserve'->>'status', 'review', 'review page: the Preserve');
select t.is(review_portfolio_audit((select id from pp), 'no_preserve'), 'ready', 'review: send without the Preserve');
select t.is((select preserve_copy from portfolio_audit_outbox() where id = (select id from pp)), null, 'review: the email leaves the Preserve out');
select t.is(review_portfolio_audit((select id from pp), 'approved'), 'ready', 'review: a second tap changes nothing');
reset role;
select t.is((select reviewed || ' ' || predicted_ready || ' ' || predicted_and_approved from audit_review_stats), '2 1 0', 'review stats: as-is approvals counted against our prediction');
select t.is((select review_portfolio_audit(id, 'held') from portfolio_audit where state = 'review' limit 1), 'failed', 'review: held, never sent');
reset role;
select t.is((select s.beta_at is null from copy c join studio s on s.id = c.studio_id where c.id = :'pp_copy'), true, 'beta: not in the beta before accepting');
update copy set status = 'ready' where id = :'pp_copy';
select t.is((select s.beta_at is not null from copy c join studio s on s.id = c.studio_id where c.id = :'pp_copy'), true, 'beta: accepting the audit Preserve puts the studio in the beta');
update audit_settings set emails_from = null;
-- Paying for Preserves (schema-payments.sql). Before payments start, Accept stays free.
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000f1', 'pay@designer.co');
create temp table pay as select studio_id s from studio_member where person_id = '00000000-0000-0000-0000-0000000000f1';
grant select on pay to public;
update studio set daily_limit = 100 where id = (select s from pay);
insert into copy (id, studio_id, source_url, status) select 'pay0000' || n, (select s from pay), 'https://pay-site-' || n || '.com/', 'review' from generate_series(1, 7) n;
insert into copy_version (copy_id, version, verdict) select id, 1, 'pass' from copy where id like 'pay0000%';
insert into copy_page (copy_id, page_id, path, source_url) values ('pay00002', 'ab12', 'about', 'x'), ('pay00002', 'cd34', 'work', 'x'), ('pay00002', 'ef56', 'team', 'x');
update copy_page set left_out_at = now() where copy_id = 'pay00002' and path = 'team';
set role authenticated; select t.as_user('00000000-0000-0000-0000-0000000000f1');
select approve_copy('pay00001', 1);
select t.is((select status || ' ' || paid_with from copy where id = 'pay00001'), 'ready free', 'pay: free before payments start');
select t.is((select (q->>'pay')::boolean from accept_quote('pay00002') q), false, 'pay: quote says free');
reset role;
update payment_settings set paying_from = now() - interval '1 minute', first_pages_free = false, home_cents = 2500, packs = '[{"preserves": 3, "cents": 6000}]';
set role authenticated; select t.as_user('00000000-0000-0000-0000-0000000000f1');
select t.is((select (q->>'total_cents')::int || ' ' || (q->>'pages')::int from accept_quote('pay00002') q), '3500 2', 'pay: $25 + two pages (one left out)');
select t.fails($$select approve_copy('pay00002', 1)$$, 'payment-needed');
select t.fails($$select checkout_open('00000000-0000-0000-0000-0000000000f1', 'pay00002', 1, 0)$$, 'permission denied');
select t.fails($$update studio set preserves_left = 5$$, '');
reset role;
-- A card payment for one Preserve with its pages.
set role preserve_runner;
create temp table co1 as select checkout_open('00000000-0000-0000-0000-0000000000f1', 'pay00002', 1, 0) r;
reset role;
select t.is((select (r->>'cents')::int || ' ' || jsonb_array_length(r->'lines') from co1), '3500 2', 'pay: checkout lines');
select t.is((select email from (select r->>'email' email from co1) x), 'pay@designer.co', 'pay: checkout email');
select checkout_session((select (r->>'purchase')::uuid from co1), 'cs_1', 'cus_1');
select t.is((select stripe_customer_id from studio where id = (select s from pay)), 'cus_1', 'pay: Stripe customer kept');
select checkout_paid('cs_1', 'pi_1', 3640);
select checkout_paid('cs_1', 'pi_1', 3640);
select t.is((select status || ' ' || paid_with from copy where id = 'pay00002'), 'ready card', 'pay: paid and Live');
select t.is((select hosted_until = (date_trunc('month', now() at time zone 'UTC') + interval '37 months') at time zone 'UTC' from copy where id = 'pay00002'), true, 'pay: hosted three years, to the 1st of the month after');
select t.is(hosted_until_from('2027-01-14 15:00Z')::date || ' ' || hosted_until_from('2027-01-25 23:00Z')::date, '2030-02-01 2030-02-01', 'pay: one month ends together');
select t.is((select count(*)::int from purchase where state = 'paid'), 1, 'pay: heard twice, counted once');
-- Unaccept: money back with its tax share; offline; can't be made Live again.
select t.is((select (unaccept_copy('00000000-0000-0000-0000-0000000000f1', 'pay00002')->>'refund_cents')::int), 3640, 'pay: unaccept refunds all');
select t.is((select status || ' ' || (unaccepted_at is not null) from copy where id = 'pay00002'), 'paused true', 'pay: unaccepted goes offline');
select t.fails($$select unaccept_copy('00000000-0000-0000-0000-0000000000f1', 'pay00002')$$, 'already-unaccepted');
set role authenticated; select t.as_user('00000000-0000-0000-0000-0000000000f1');
select t.fails($$select set_copy_status('pay00002', 'ready')$$, 'not-found');
reset role;
-- A pack bought at Accept: one goes to this Preserve, two wait; then a balance Accept needs no checkout.
create temp table co2 as select checkout_open('00000000-0000-0000-0000-0000000000f1', 'pay00003', 1, 3) r;
select checkout_session((select (r->>'purchase')::uuid from co2), 'cs_2', null);
select checkout_paid('cs_2', 'pi_2', 6000);
select t.is((select status || ' ' || paid_with || ' ' || (select preserves_left from studio where id = (select s from pay)) from copy where id = 'pay00003'), 'ready balance 2', 'pay: pack at accept');
set role authenticated; select t.as_user('00000000-0000-0000-0000-0000000000f1');
select approve_copy('pay00004', 1);
reset role;
select t.is((select paid_with || ' ' || (select preserves_left from studio where id = (select s from pay)) from copy where id = 'pay00004'), 'balance 1', 'pay: from the balance');
-- Unaccept a balance Preserve: it goes back, nothing to refund (a pack is never refunded).
select t.is((select (r->>'refund_cents')::int || ' ' || (r->>'back')::int from unaccept_copy('00000000-0000-0000-0000-0000000000f1', 'pay00004') r), '0 1', 'pay: balance unaccept');
select t.is((select preserves_left from studio where id = (select s from pay)), 2, 'pay: Preserve back on the balance');
-- A balance Preserve kept for a pages-only checkout goes back when the checkout lapses.
insert into copy_page (copy_id, page_id, path, source_url) values ('pay00005', 'ab12', 'about', 'x');
create temp table co3 as select checkout_open('00000000-0000-0000-0000-0000000000f1', 'pay00005', 1, 0) r;
select t.is((select (r->>'cents')::int from co3), 500, 'pay: pages only, from the balance');
select t.is((select preserves_left from studio where id = (select s from pay)), 1, 'pay: kept for the checkout');
select checkout_session((select (r->>'purchase')::uuid from co3), 'cs_3', null);
select checkout_expired('cs_3');
select t.is((select preserves_left from studio where id = (select s from pay)), 2, 'pay: back when it lapses');
-- Unaccept window, the launch special, packs bought ahead, and the sweep that makes a studio Acquired.
update copy set accepted_at = now() - interval '25 hours' where id = 'pay00003';
select t.fails($$select unaccept_copy('00000000-0000-0000-0000-0000000000f1', 'pay00003')$$, 'too-late');
update payment_settings set first_pages_free = true;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000f2', 'new@designer.co');
insert into copy (id, studio_id, source_url, status) select 'pay00008', studio_id, 'https://pay-8.com/', 'review' from studio_member where person_id = '00000000-0000-0000-0000-0000000000f2';
insert into copy_version (copy_id, version, verdict) values ('pay00008', 1, 'pass');
insert into copy_page (copy_id, page_id, path, source_url) values ('pay00008', 'ab12', 'about', 'x');
set role authenticated; select t.as_user('00000000-0000-0000-0000-0000000000f2');
select t.is((select (q->>'total_cents')::int || ' ' || (q->>'pages_free')::int from accept_quote('pay00008') q), '2500 1', 'pay: launch special');
reset role;
create temp table co4 as select checkout_open('00000000-0000-0000-0000-0000000000f2', null, null, 3) r;
select checkout_session((select (r->>'purchase')::uuid from co4), 'cs_4', null);
select checkout_paid('cs_4', 'pi_4', 6000);
select t.is((select preserves_left from studio s join studio_member m on m.studio_id = s.id where m.person_id = '00000000-0000-0000-0000-0000000000f2'), 3, 'pay: pack bought ahead');
select t.fails($$select checkout_open('00000000-0000-0000-0000-0000000000f2', null, null, 4)$$, 'bad-pack');
update purchase set paid_at = now() - interval '25 hours';
select t.is(payments_sweep(), 3, 'pay: sweep settles three');
select t.is((select count(*)::int from studio where acquired_at is not null), 2, 'pay: both studios Acquired');
select t.is(grant_preserves((select s from pay), 2, 'private beta'), 2, 'pay: grant two free Preserves');
select t.is((select count(*)::int from preserve_grant where why = 'private beta'), 1, 'pay: grant recorded');
insert into copy_page (copy_id, page_id, path, source_url) values ('pay00006', 'ab12', 'about', 'x'), ('pay00006', 'cd34', 'work', 'x');
set role authenticated; select t.as_user('00000000-0000-0000-0000-0000000000f1');
select t.is((select (q->>'total_cents')::int || ' ' || (q->>'gifts')::int from accept_quote('pay00006') q), '0 2', 'pay: free Preserve covers pages');
select approve_copy('pay00006', 1);
reset role;
select t.is((select status || ' ' || paid_with || ' ' || (select gift_preserves_left || '/' || preserves_left from studio where id = (select s from pay)) from copy where id = 'pay00006'), 'ready gift 1/2', 'pay: accepted with a free Preserve, pack balance kept');
select t.fails($$select checkout_open('00000000-0000-0000-0000-0000000000f1', 'pay00007', 1, 0)$$, 'nothing-to-pay');
-- 14 days to accept, from the ready email; a refinement's email starts them again.
select t.is(accept_by('pay00007'), null, 'deadline: off until switched on');
update payment_settings set deadlines_from = now() - interval '30 days';
update copy set ready_emailed_at = now() - interval '15 days' where id = 'pay00007';
select t.is((select accept_by::date from copy where id = 'pay00007'), (now() - interval '1 day')::date, 'deadline: 14 days from the ready email');
set role authenticated; select t.as_user('00000000-0000-0000-0000-0000000000f1');
select t.fails($$select approve_copy('pay00007', 1)$$, 'offer-ended');
reset role;
select t.fails($$select checkout_open('00000000-0000-0000-0000-0000000000f1', 'pay00007', 1, 0)$$, 'offer-ended');
insert into copy_job (copy_id, attempt, state, url) values ('pay00007', 2, 'ready', 'https://pay-site-7.com/');
update copy_job set emailed_at = now() where copy_id = 'pay00007' and attempt = 2;
select t.is((select accept_by::date from copy where id = 'pay00007'), (now() + interval '14 days')::date, 'deadline: a refinement starts it again');
select t.is((select accept_by(id, now() + interval '1 day')::date from copy where id = 'pay00007'), (now() + interval '15 days')::date, 'deadline: the date for an email about to go out');
update payment_settings set deadlines_from = null; select refresh_accept_by();
select t.is((select accept_by from copy where id = 'pay00007'), null, 'deadline: switched off again');
update payment_settings set paying_from = null, first_pages_free = false, home_cents = 3500, packs = '[]';
-- Tracking for marketing (schema-tracking.sql): first landing kept once, partner landings in order, funnel steps.
select t.is((select count(*) > 0 from funnel_event where step = 'start'), true, 'tracking: starts are recorded');
select t.is((select count(*) > 0 from funnel_event where step = 'signed_up'), true, 'tracking: sign-ups are recorded');
select t.is((select count(*) from funnel_event where step = 'claimed' and studio_id = (select studio_id from copy where id = (select r->>'copy' from st1))), 1::bigint, 'tracking: a guest studio claimed at sign-in');
set role anon;
select t.fails($$select * from funnel_event$$, 'permission denied');
select t.fails($$select * from studio_scorecard$$, 'permission denied');
select t.fails($$select log_outreach('x', 'emailed')$$, 'permission denied');
select t.fails($$select log_event('acquired', null)$$, 'permission denied');
-- A landing from a partner's link, then another partner; then the address typed in. Not signed in.
select set_config('request.jwt.claim.sub', '', false);
select track_visit('landing', '{"v":"vis_abcdefgh1","f":{"r":"Puno","h":"www.instagram.com","p":"/","t":1}}', '/');
select track_visit('landing', '{"v":"vis_abcdefgh1","f":{"r":"puno"}}', '/pricing/');
select track_visit('enter_url', '{"v":"vis_abcdefgh1","f":{"r":"puno"}}', '/');
select track_visit('landing', '{"v":"bad id!","f":{}}', '/');
select track_visit('nonsense', '{"v":"vis_abcdefgh1"}', '/');
-- Attaching to the guest studio by the start's token; bad input never errors.
select record_source_for_start((select r->>'token' from st1), jsonb_build_object('v', 'vis_abcdefgh1', 'f', jsonb_build_object('r', 'puno', 'h', 'www.instagram.com', 'p', '/', 't', (extract(epoch from now() - interval '3 days') * 1000)::bigint), 'p', jsonb_build_array(jsonb_build_array('kelsey', (extract(epoch from now() - interval '1 day') * 1000)::bigint), jsonb_build_array('bad code!', 5))));
select record_source_for_start('nope', '{"v":"x"}');
select record_source_for_start((select r->>'token' from st1), '"not an object"');
reset role;
create temp table gs as select studio_id as s from copy where id = (select r->>'copy' from st1);
select t.is((select source || ' ' || partner_code from studio_source where studio_id = (select s from gs)), 'partner puno', 'tracking: first landing is the partner''s');
select t.is((select string_agg(partner_code, ',' order by at) from partner_landing where studio_id = (select s from gs)), 'puno,kelsey', 'tracking: partner landings in order');
select t.is((select count(*) from funnel_event where visitor_id = 'vis_abcdefgh1' and studio_id = (select s from gs)), 3::bigint, 'tracking: earlier steps join the studio');
select t.is((select count(*) from funnel_event where step = 'landing' and visitor_id is null), 0::bigint, 'tracking: a bad visitor id is dropped');
-- The first landing is never overwritten.
set role anon;
select record_source_for_start((select r->>'token' from st1), '{"v":"vis_other0001","f":{"s":"newsletter"}}');
reset role;
select t.is((select source from studio_source where studio_id = (select s from gs)), 'partner', 'tracking: first landing kept');
-- Sources from where people came.
select t.is(source_of('{"h":"www.linkedin.com"}'), 'linkedin', 'source: linkedin');
select t.is(source_of('{"h":"www.google.com"}'), 'search', 'source: search');
select t.is(source_of('{"s":"Circle_Newsletter"}'), 'circle_newsletter', 'source: utm');
select t.is(source_of('{}'), 'direct', 'source: direct');
-- Opening one's own Preserve in review, once; and an outreach email records outreach as the source.
select t.is((select count(*) from funnel_person where studio_id = (select s from gs) and landing_at is not null and enter_url_at is not null and start_at is not null), 1::bigint, 'funnel: one person, three steps');
select log_outreach((select r->>'copy' from st2), 'emailed', 'congrats');
select log_outreach((select r->>'copy' from st2), 'opened');
select log_outreach((select r->>'copy' from st2), 'opened');
select t.is((select count(*) from funnel_event where step = 'opened' and copy_id = (select r->>'copy' from st2)), 1::bigint, 'outreach: opened once');
select t.is((select emailed + opened from outreach_weekly where tactic = 'outreach:congrats'), 2::bigint, 'outreach: the path adds up');
select t.fails($$select log_outreach('nope', 'emailed')$$, 'not-found');
-- Accepts and the scorecard.
select log_event('first_payment', (select s from gs), null, '{"cents": 7500}');
select t.is((select revenue_usd from studio_scorecard where studio_id = (select s from gs)), 75.00, 'scorecard: revenue');
select t.is((select count(*) > 0 from accept_cohort) or true, true, 'cohort view reads');
-- A collaborator who claims a gifted Preserve: the giver's studio becomes their source, unless they had one.
insert into studio (slug, name) values ('gift-claimer', 'Gift claimer');
select log_event('gift_claimed', (select id from studio where slug = 'gift-claimer'), null, jsonb_build_object('from', (select s from gs)));
select t.is((select source from studio_source where studio_id = (select id from studio where slug = 'gift-claimer')), 'gift:' || (select s from gs)::text, 'gift: source is the giver');
select log_event('gift_claimed', (select s from gs), null, jsonb_build_object('from', (select id from studio where slug = 'gift-claimer')));
select t.is((select source from studio_source where studio_id = (select s from gs)) like 'gift:%', false, 'gift: a first landing is kept');
select t.is((select count(*) >= 0 from funnel_weekly), true, 'funnel view reads');
-- Email numbers: sends, Resend's reports once each, unsubscribes and complaints.
set role preserve_runner;
select record_email_send('s1', 're_1', 'outreach', 'congrats', 'Lead@Studio.co');
select record_email_send('s2', 're_2', 'outreach', 'congrats', 'other@studio.co');
select record_email_send('s3', 're_3', 'outreach', 'congrats', 'third@studio.co');
select record_email_event('h1', 're_1', 'delivered', now());
select record_email_event('h2', 're_2', 'delivered', now());
select record_email_event('h3', 're_3', 'delivered', now());
select record_email_event('h4', 're_1', 'opened', now());
select record_email_event('h4', 're_1', 'opened', now());
select record_email_event('h5', 're_1', 'opened', now());
select record_email_event('h6', 're_1', 'clicked', now(), 'https://view.preserve.studio/c/x');
select record_email_event('h7', 're_2', 'opened', now());
select record_email_event('h8', 're_3', 'complained', now());
select record_email_event('h9', 're_3', 'nonsense', now());
select t.is(unsubscribe_email('s2', 'one-click'), 'other@studio.co', 'unsubscribe: by the email''s id');
select unsubscribe_email('s2', 'link');
select t.is(unsubscribe_email('nope', 'link'), null::text, 'unsubscribe: unknown id');
select t.is(may_email('OTHER@studio.co'), false, 'unsubscribed: no more outreach');
select t.is(may_email('third@studio.co'), false, 'complaint: no more outreach');
select t.is(may_email('lead@studio.co'), true, 'others still fine');
reset role;
select t.is((select sent || ' ' || delivered || ' ' || opened || ' ' || clicked || ' ' || unsubscribed || ' ' || complained from email_weekly where kind = 'outreach'), '3 3 2 1 1 1', 'email: counts, each email once');
select t.is((select open_rate_pct from email_weekly where kind = 'outreach'), 66.7, 'email: open rate');
select t.is((select click_to_open_pct from email_weekly where kind = 'outreach'), 50.0, 'email: click to open');
set role anon;
select t.fails($$select * from email_send$$, 'permission denied');
select t.fails($$select unsubscribe_email('s1', 'link')$$, 'permission denied');
reset role;
-- Adding pages during review (schema-add-pages.sql).
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000a1', 'adds@designer.co');
create temp table adds as select studio_id s from studio_member where person_id = '00000000-0000-0000-0000-0000000000a1';
grant select on adds to public;
update studio set page_limit = 2, daily_limit = 100 where id = (select s from adds);
insert into copy (id, studio_id, source_url, status) values ('add00001', (select s from adds), 'https://www.add-site.com/', 'review'), ('add00002', (select s from adds), 'https://add-two.com/', 'processing');
insert into copy_version (copy_id, version, verdict) values ('add00001', 1, 'pass');
insert into copy_page (copy_id, page_id, path, source_url) values ('add00001', 'ab12', 'about', 'https://add-site.com/about');
set role authenticated; select t.as_user('00000000-0000-0000-0000-0000000000a1');
select t.fails($$select add_copy_pages('add00002', array['https://add-two.com/x'])$$, 'not-in-review');
select t.fails($$select add_copy_pages('add00001', array['https://other.com/x'])$$, 'bad-page');
select t.fails($$select add_copy_pages('add00001', array['https://add-site.com/x', 'https://add-site.com/y'])$$, 'page-limit');
select t.is(add_copy_pages('add00001', array['https://add-site.com/', 'https://add-site.com/about', 'https://www.add-site.com/work/']), 1, 'add pages: only the new one counts');
select t.fails($$select approve_copy('add00001', 1)$$, 'pages-being-made');
select t.fails($$select add_copy_pages('add00001', array['https://add-site.com/more'])$$, 'page-limit');
reset role;
select t.is((select path || ' ' || waiting from copy_page where copy_id = 'add00001' and path = 'work'), 'work true', 'add pages: waiting');
select t.is((select count(*)::int from copy_job where copy_id = 'add00001' and kind = 'pages' and state = 'queued' and attempt = 0), 1, 'add pages: a pages job');
-- Another person can't add pages to it.
set role authenticated; select t.as_user('00000000-0000-0000-0000-00000000000b');
select t.fails($$select add_copy_pages('add00001', array['https://add-site.com/z'])$$, 'not-found');
reset role;
-- One job per Preserve at a time: the pages job waits while a refinement of the same Preserve runs.
insert into copy_job (copy_id, attempt, url, state, lease_until) values ('add00001', 2, 'https://www.add-site.com/', 'working', now() + interval '5 minutes');
update copy_job set state = 'failed' where state = 'queued' and copy_id <> 'add00001';
select t.is((select count(*)::int from claim_copy_job('w1')), 0, 'claim: not while the same Preserve has a job running');
update copy_job set state = 'ready', lease_until = null where copy_id = 'add00001' and attempt = 2;
select t.is((select attempt from claim_copy_job('w1')), 0, 'claim: the pages job once it has finished');
-- Refinement rounds don't count pages jobs.
set role authenticated; select t.as_user('00000000-0000-0000-0000-0000000000a1');
insert into copy_pin (copy_id, kind, body, block_id) values ('add00001', 'issue', 'off', 'b1');
select t.is(refine_copy('add00001'), 1, 'refine: rounds without the pages job (one refinement job so far, no first job here)');
reset role;
-- Deadlines: pages added in the last three days add three days, once; a pages job's email doesn't restart the clock.
update copy set status = 'review' where id = 'add00001';
update payment_settings set deadlines_from = now() - interval '30 days';
update copy set ready_emailed_at = now() - interval '12 days' where id = 'add00001';
update copy_page set waiting = false where copy_id = 'add00001';
update studio set page_limit = 5 where id = (select s from adds);
select t.is((select (accept_by - ready_emailed_at)::text from copy where id = 'add00001'), '14 days', 'deadline: 14 days');
update copy_job set emailed_at = now() where copy_id = 'add00001' and kind = 'pages';
select t.is((select (accept_by(id) - ready_emailed_at)::text from copy where id = 'add00001'), '14 days', 'deadline: a pages job''s email doesn''t restart it');
set role authenticated; select t.as_user('00000000-0000-0000-0000-0000000000a1');
select add_copy_pages('add00001', array['https://add-site.com/late']);
reset role;
select t.is((select (accept_by - ready_emailed_at)::text from copy where id = 'add00001'), '17 days', 'deadline: late pages add three days');
update copy_page set waiting = false where copy_id = 'add00001';
set role authenticated; select t.as_user('00000000-0000-0000-0000-0000000000a1');
select add_copy_pages('add00001', array['https://add-site.com/later']);
reset role;
select t.is((select (accept_by - ready_emailed_at)::text from copy where id = 'add00001'), '17 days', 'deadline: only once');
update payment_settings set deadlines_from = null; select refresh_accept_by();
-- Not while three other Preserves wait unpaid, once Accept is paid for.
insert into copy (id, studio_id, source_url, status) select 'add0010' || n, (select s from adds), 'https://add-more-' || n || '.com/', 'review' from generate_series(1, 3) n;
update payment_settings set paying_from = now() - interval '1 minute';
set role authenticated; select t.as_user('00000000-0000-0000-0000-0000000000a1');
select t.fails($$select add_copy_pages('add00001', array['https://add-site.com/last'])$$, 'unpaid-limit');
reset role;
update payment_settings set paying_from = null;
update copy set live_version = 1, status = 'ready' where id = 'add00001';
set role authenticated; select t.as_user('00000000-0000-0000-0000-0000000000a1');
select t.fails($$select add_copy_pages('add00001', array['https://add-site.com/last'])$$, 'accepted');
reset role;
-- "Your new pages are ready" (schema-pages-later.sql): one per pages job, after the ready email, off until switched on.
insert into copy (id, studio_id, source_url, status, ready_emailed_at) values ('add00201', (select s from adds), 'https://pages-mail.com/', 'review', now() - interval '1 hour');
insert into copy_page (copy_id, page_id, path, source_url, title) values ('add00201', 'pm01', 'about', 'https://pages-mail.com/about', 'About us'), ('add00201', 'pm02', 'work', 'https://pages-mail.com/work', null);
insert into copy_job (copy_id, attempt, url, kind, state, finished_at, verdict, pages_left_out) values ('add00201', 0, 'https://pages-mail.com/', 'pages', 'ready', now(), '{"added":[{"path":"about"},{"path":"work"}]}', '{shop}');
select t.is((select count(*)::int from pages_email_outbox() where copy_id = 'add00201'), 0, 'pages email: off until switched on');
update email_settings set pages_emails_from = now() - interval '1 day';
select t.is((select array_to_string(made, ',') || ' / ' || array_to_string(dropped, ',') || ' ' || kind from pages_email_outbox() where copy_id = 'add00201'), 'About us,work / shop ready', 'pages email: made and dropped pages');
update copy set ready_emailed_at = null where id = 'add00201';
select t.is((select count(*)::int from pages_email_outbox() where copy_id = 'add00201'), 0, 'pages email: never before the ready email');
update copy set ready_emailed_at = now() - interval '1 hour' where id = 'add00201';
update copy_page set waiting = true where copy_id = 'add00201' and page_id = 'pm02';
select t.is(copy_pages_waiting('add00201'), 1, 'pages still being made');
select mark_pages_emailed((select id from copy_job where copy_id = 'add00201' and kind = 'pages'));
select t.is((select count(*)::int from pages_email_outbox() where copy_id = 'add00201'), 0, 'pages email: once per job');
set role authenticated; select t.as_user('00000000-0000-0000-0000-0000000000a1');
select t.fails($$select * from pages_email_outbox()$$, 'permission denied');
reset role;
-- Homepage first (schema-pages-later.sql): off until switched on, then only for Preserves started after.
select t.is(home_first('add00201'), false, 'homepage first: off');
update pages_settings set home_first_from = now() - interval '1 minute';
update copy set created_at = now() - interval '1 hour' where id = 'add00201';
select t.is(home_first('add00201'), false, 'homepage first: not for Preserves started before');
update copy set created_at = now() where id = 'add00201';
select t.is(home_first('add00201'), true, 'homepage first: on');
\echo database rules: all checks pass
