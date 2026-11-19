-- Private owner analytics. Additive: no invitation, account or payment data changes.
create table if not exists invitation_analytics_events (
  event_id uuid primary key,
  site_name text not null,
  event_type text not null check (event_type in ('view', 'open', 'directions', 'calendar')),
  session_id uuid not null,
  created_at timestamptz not null default now(),
  ip inet,
  country text,
  region text,
  city text,
  device text not null,
  os text not null,
  browser text not null,
  referrer text,
  source text
);
create index if not exists invitation_analytics_site_time on invitation_analytics_events(site_name, created_at desc);
create index if not exists invitation_analytics_time on invitation_analytics_events(created_at desc);
create index if not exists invitation_analytics_ip_time on invitation_analytics_events(ip, created_at desc);
create index if not exists invitation_analytics_session on invitation_analytics_events(site_name, session_id, event_type);

create table if not exists invitation_analytics_login_limits (
  ip_hash text primary key,
  started_at timestamptz not null default now(),
  attempts integer not null default 1
);

-- The server connects as the table owner. Browser/Data API roles get no policy,
-- so these reports stay private even if a Data API is enabled later.
alter table invitation_analytics_events enable row level security;
alter table invitation_analytics_login_limits enable row level security;
revoke all on invitation_analytics_events, invitation_analytics_login_limits from public;
