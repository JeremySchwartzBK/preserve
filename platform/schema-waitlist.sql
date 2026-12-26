-- Private beta list (website: site/functions/api/waitlist.js and api/audit.js): free portfolio audit requests that
-- also join the waitlist. One row per email. Not applied until the waitlist
-- goes live; until then sign-ups sit in the site's FORMS KV store as kind "waitlist".
create table if not exists waitlist (
  email text primary key,
  portfolio_url text,
  audit_status text not null default 'requested' check (audit_status in ('requested', 'running', 'sent', 'failed')),
  audit_sent_at timestamptz,
  platform text,
  sites_per_year text,
  utm_source text, utm_medium text, utm_campaign text, ref text, referrer text, landing text, page text,
  visitor_id text,                 -- pv_src's v (schema-tracking.sql), to join source and partner credit later
  src jsonb,                       -- the whole pv_src record as the browser had it
  country text,
  created_at timestamptz not null default now(),
  invite_code text unique,         -- the code in the person's invite link
  invited_at timestamptz
);
alter table waitlist enable row level security;   -- no policies: only the service role and security definer functions
