-- Orbio runs table for the Supabase Data API setup (SUPABASE_URL + SUPABASE_SECRET_KEY).
-- One row per run, with the whole run as JSON in `data`. Run once in the Supabase SQL Editor.
-- With DATABASE_URL instead, use supabase/migrations and npm run db:migrate.
create table if not exists public.runs (
  id text primary key,
  status text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  data jsonb not null
);

create index if not exists runs_created_at_idx on public.runs (created_at desc);

-- Row level security on, with no policies: the browser keys can't read or write runs.
-- Only the Orbio server, using the secret key, can.
alter table public.runs enable row level security;
