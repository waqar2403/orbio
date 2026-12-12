create schema if not exists orbio;

create table if not exists orbio.runs (
  id text primary key check (id ~ '^[a-z0-9-]+$'),
  payload jsonb not null check (jsonb_typeof(payload) = 'object' and payload ? 'id' and payload->>'id' = id),
  created_at bigint generated always as ((payload->>'createdAt')::bigint) stored not null
);

create index if not exists runs_created_at_idx on orbio.runs (created_at desc, id);
alter table orbio.runs enable row level security;
