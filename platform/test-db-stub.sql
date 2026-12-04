-- The parts of Supabase the schema files lean on, for the local test database only (test-db.sh).
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
-- The hosted runner's own database role (made by hand in production; schema-unsupported.sql and schema-adobe.sql grant to it).
create role preserve_runner nologin;
create schema auth;
create table auth.users (id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb default '{}');
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth to anon, authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role;
-- Supabase gives its roles rights on everything new in public; the schema files take away what they shouldn't have.
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
