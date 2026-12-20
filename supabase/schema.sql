-- Run this ONCE in Supabase -> SQL Editor -> New Query -> Run
-- No puzzle uploading/seeding required! Puzzles load at 0ms from Render CDN,
-- and Supabase stores only your live cross-device progress & AI coach cache.

-- 1. FSRS Spaced Repetition Reviews (synced across PC, phone, tablet)
create table if not exists public.user_reviews (
  profile_id text not null default 'main',
  puzzle_id text not null,
  cluster_id integer not null,
  due timestamptz not null default now(),
  stability double precision not null default 0,
  difficulty double precision not null default 0,
  elapsed_days integer not null default 0,
  scheduled_days integer not null default 0,
  learning_steps integer not null default 0,
  reps integer not null default 0,
  lapses integer not null default 0,
  state integer not null default 0,
  last_review timestamptz,
  last_solve_ms integer,
  updated_at timestamptz not null default now(),
  primary key (profile_id, puzzle_id)
);

create index if not exists idx_user_reviews_profile_due
  on public.user_reviews (profile_id, due asc);

-- 2. Heatmap & Dojo Solved Puzzle Tracker (synced across devices)
create table if not exists public.user_solved (
  profile_id text not null default 'main',
  puzzle_id text not null,
  solved_at timestamptz not null default now(),
  primary key (profile_id, puzzle_id)
);

create index if not exists idx_user_solved_profile
  on public.user_solved (profile_id);

-- 3. Shared AI Coach Explanation Cache (generated once, instant everywhere)
create table if not exists public.ai_explanations (
  cache_key text primary key,
  fen text not null,
  move_played_uci text not null,
  explanation text not null,
  model text not null default 'gemini',
  created_at timestamptz not null default now()
);

-- Enable Row Level Security with personal-app read/write policies
alter table public.user_reviews enable row level security;
alter table public.user_solved enable row level security;
alter table public.ai_explanations enable row level security;

drop policy if exists "public rw user_reviews" on public.user_reviews;
create policy "public rw user_reviews"
  on public.user_reviews for all using (true) with check (true);

drop policy if exists "public rw user_solved" on public.user_solved;
create policy "public rw user_solved"
  on public.user_solved for all using (true) with check (true);

drop policy if exists "public rw ai_explanations" on public.ai_explanations;
create policy "public rw ai_explanations"
  on public.ai_explanations for all using (true) with check (true);
