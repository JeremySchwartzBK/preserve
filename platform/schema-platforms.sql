-- Which platforms each designer builds on (Jeremy, 2026-12-26: track it on the account, so marketing can use it for
-- expanded coverage launches; shape asked by the marketing thread). Nothing is copied: views read three places, so a
-- person's audit counts for their studio as soon as they sign in with the same email.
-- - Preserves (copy): every site submitted. The runner covers Squarespace only in production, so a copy that didn't
--   fail is Squarespace.
-- - Sites we couldn't preserve (unsupported_site, schema-unsupported.sql): the platforms the page showed signs of.
-- - Free portfolio audits (portfolio_audit, schema-portfolio-audit.sql): the platform of each client site checked.
-- Platform names: squarespace, shopify, webflow, framer, wix, wordpress, showit, custom (a site on none of those),
-- unknown. Views are read by us only (service role), never by the app.
-- Safe to run more than once. make_platform_views() is run again from schema-portfolio-audit.sql when that file
-- comes later, so the audit part appears once the audit's table exists.

create or replace function platform_name(v text) returns text language sql immutable as $$
  select case lower(coalesce(trim(v), ''))
    when 'squarespace' then 'squarespace' when 'shopify' then 'shopify' when 'webflow' then 'webflow'
    when 'framer' then 'framer' when 'wix' then 'wix' when 'wordpress' then 'wordpress' when 'showit' then 'showit'
    when 'other' then 'custom' when 'custom' then 'custom' when 'any' then 'custom' when '' then 'unknown'
    else 'unknown' end
$$;

create or replace function make_platform_views() returns void language plpgsql security definer set search_path = public as $$
declare audit text := '';
begin
  if to_regclass('public.portfolio_audit') is not null then
    -- One row per client site an audit checked. email is the address the audit was asked for; studio_id is filled
    -- when that address belongs to someone with an account. consent: the wording shown at sign-up.
    audit := $q$
    union all
    select m.studio_id, lower(a.email), platform_name(p->>'platform'), 'audit', false,
           lower(coalesce(p->>'liveUrl', p->>'caseUrl', '')), a.requested_at, a.source->>'consent'
      from portfolio_audit a
      cross join lateral jsonb_array_elements(coalesce(a.result->'projects', '[]'::jsonb)) p
      left join person pe on lower(pe.email) = lower(a.email)
      left join lateral (select studio_id from studio_member sm where sm.person_id = pe.id order by sm.studio_id limit 1) m on true
     where p ? 'platform' and a.reuse_of is null$q$;
  end if;
  execute 'drop view if exists platform_rank, studio_platform, platform_seen';
  execute $v$
  create view platform_seen as
    select c.studio_id, lower(pe.email) as email, 'squarespace'::text as platform, 'submitted'::text as source,
           false as unsupported, lower(c.source_url) as site, c.created_at as seen_at, null::text as consent
      from copy c left join person pe on pe.id = c.created_by
     where c.status <> 'failed' and c.studio_id is not null
    union all
    select coalesce(u.studio_id, m.studio_id), lower(pe.email),
           case when cardinality(u.seen) = 0 then 'custom' else platform_name(s.p) end, 'submitted', true,
           lower(u.host), u.created_at, null
      from unsupported_site u
      join person pe on pe.id = u.person_id
      left join lateral (select studio_id from studio_member sm where sm.person_id = u.person_id order by sm.studio_id limit 1) m on true
      left join lateral unnest(case when cardinality(u.seen) = 0 then array[null::text] else u.seen end) s(p) on true
  $v$ || audit;
  -- Per studio (or, for an audit by someone without an account, per email) and platform.
  execute $v$
  create view studio_platform as
    select studio_id, case when studio_id is null then email end as email, platform,
           count(distinct site) filter (where source = 'submitted') as sites_submitted,
           count(distinct site) filter (where source = 'audit') as sites_audited,
           count(distinct site) filter (where unsupported) as sites_unsupported,
           min(seen_at) as first_seen, max(seen_at) as last_seen,
           (array_agg(consent order by seen_at desc) filter (where consent is not null))[1] as consent
      from platform_seen where platform <> 'unknown'
     group by 1, 2, 3
  $v$;
  -- One row per platform, to pick the next one to open and who hears first.
  execute $v$
  create view platform_rank as
    select platform,
           count(distinct studio_id) as studios,
           count(distinct email) filter (where studio_id is null) as audit_only_emails,
           sum(sites_submitted + sites_audited) as sites,
           sum(sites_unsupported) as unsupported_submissions
      from studio_platform group by 1 order by 2 desc, 3 desc
  $v$;
  execute 'revoke all on platform_seen, studio_platform, platform_rank from anon, authenticated';
end $$;
revoke all on function make_platform_views() from public, anon, authenticated;
select make_platform_views();
