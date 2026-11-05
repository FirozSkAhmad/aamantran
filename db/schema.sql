-- The database behind the studio and publishing (Neon Postgres). These tables
-- replace data/drafts and data/sites from the dev server (ARCHITECTURE.md §2.6).
-- Guests opening a link never read from here: publishing also writes the site to
-- Blob storage, so a sleeping free-tier database can't slow a guest down.
-- Safe to run again: every statement only creates what's missing.

-- A studio session's details, behind the "see it on your phone" QR code.
create table if not exists drafts (
  id          text primary key,
  key         text not null,              -- only the studio that made it may change it
  template_id text not null,
  data        jsonb not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- A published invitation, at its own link (`name`).
create table if not exists sites (
  name           text primary key,         -- unique: two people can't take one link
  template_id    text not null,
  version        text,                     -- the frozen template release, once releases exist
  plan           text not null,
  data           jsonb not null,
  created_at     timestamptz not null default now(),
  expires_at     timestamptz not null,
  payment_status text not null default 'pending'  -- pending until Razorpay is wired in
);

-- Payments for a site, once checkout exists.
create table if not exists payments (
  id           text primary key,
  site_name    text not null references sites (name),
  provider_ref text,
  amount       integer not null,           -- in paise
  status       text not null,
  created_at   timestamptz not null default now()
);

-- Old drafts are cleared out by age.
create index if not exists drafts_updated_at on drafts (updated_at);
