-- HomeScore prototype schema. Run in the Supabase SQL editor, then set
-- VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY (see .env.example).

create table if not exists homes (
  id uuid primary key,
  name text not null,
  home_type text not null check (home_type in ('house', 'apartment', 'townhouse')),
  units text not null default 'm' check (units in ('m', 'ft')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists floors (
  id uuid primary key,
  home_id uuid not null references homes (id) on delete cascade,
  name text not null,
  level int not null
);

create table if not exists rooms (
  id uuid primary key,
  home_id uuid not null references homes (id) on delete cascade,
  floor_id uuid not null references floors (id) on delete cascade,
  name text not null,
  type text not null,
  -- complete | partial | not_scanned, computed by the app on every save
  status text not null default 'not_scanned',
  -- { length, width, height, doors, windows } in metres
  dimensions jsonb,
  -- { source, recordedAt, durationSec, checkpoints[], hasVideo }
  capture jsonb,
  -- { [questionId]: 'yes' | 'no' | 'unsure' }
  answers jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists floors_home_id_idx on floors (home_id);
create index if not exists rooms_home_id_idx on rooms (home_id);

-- HACKATHON ONLY: the prototype has no sign-in, so the anon key can read and
-- write everything. Replace these with per-user policies before real use.
alter table homes enable row level security;
alter table floors enable row level security;
alter table rooms enable row level security;
create policy "demo full access" on homes for all to anon using (true) with check (true);
create policy "demo full access" on floors for all to anon using (true) with check (true);
create policy "demo full access" on rooms for all to anon using (true) with check (true);

-- Debug log: the app inserts errors and flow breadcrumbs here (src/lib/debug.ts).
-- Read it with `npm run debug:logs`, which uses the service role key.
create table if not exists debug_events (
  id uuid primary key,
  created_at timestamptz not null default now(),
  occurred_at timestamptz not null,
  session_id text not null,
  level text not null check (level in ('info', 'warn', 'error')),
  event text not null,
  message text,
  data jsonb,
  route text,
  app_version text,
  user_agent text
);

create index if not exists debug_events_occurred_at_idx on debug_events (occurred_at desc);
create index if not exists debug_events_session_idx on debug_events (session_id);

-- The browser may only add events, never read them back: no select policy for anon.
alter table debug_events enable row level security;
create policy "anon can insert debug events" on debug_events for insert to anon with check (true);

-- Table privileges for the Data API. Newer Supabase projects don't grant these
-- automatically, so without them every request fails with "permission denied".
grant usage on schema public to anon, service_role;
grant select, insert, update, delete on homes, floors, rooms to anon;
grant all on homes, floors, rooms, debug_events to service_role;
-- The browser may only add debug events, never read them.
grant insert on debug_events to anon;
