-- Run this once in Supabase -> SQL Editor -> New Query

-- 1. Personal Blunder Archetypes (12 Cards)
create table if not exists public.patterns (
  cluster_id integer primary key,
  short_name text not null,
  title text not null,
  mental_checklist text not null,
  count integer not null default 0,
  human_fixable_count integer not null default 0,
  avg_wdl_drop double precision not null default 0,
  avg_human_fixability double precision not null default 0,
  dominant_phase text not null default 'Middlegame',
  top_tags jsonb not null default '[]'::jsonb,
  elo_leak_score double precision not null default 0,
  exemplar_puzzle_ids jsonb not null default '[]'::jsonb
);

-- 2. Cleaned Puzzles (2,885 positions)
create table if not exists public.puzzles (
  id text primary key,
  game_idx integer not null,
  cluster_id integer not null references public.patterns(cluster_id) on delete cascade,
  phase text not null,
  my_color text not null check (my_color in ('white', 'black')),
  ply integer not null,
  fen text not null,
  move_played_uci text not null,
  move_played_san text not null,
  best_move_uci text not null,
  best_move_san text not null,
  refutation_uci text not null default '',
  refutation_san text not null default '',
  wdl_drop double precision not null,
  severity text not null,
  maia_human_spots_best double precision not null default 0.5,
  fixable_priority double precision not null default 0,
  tags jsonb not null default '[]'::jsonb,
  spotlight_squares jsonb not null default '[]'::jsonb,
  ghost_twin_ids jsonb not null default '[]'::jsonb
);

create index if not exists idx_puzzles_cluster_priority
  on public.puzzles (cluster_id, fixable_priority desc);
create index if not exists idx_puzzles_maia
  on public.puzzles (maia_human_spots_best desc, fixable_priority desc);

-- 3. FSRS Spaced Repetition State (1 row per practiced puzzle)
create table if not exists public.review_states (
  puzzle_id text primary key references public.puzzles(id) on delete cascade,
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
  updated_at timestamptz not null default now()
);

create index if not exists idx_review_states_due on public.review_states (due asc);

-- 4. Cached AI Coach Explanations (never pay or wait twice for the same position)
create table if not exists public.ai_explanations (
  cache_key text primary key,
  fen text not null,
  move_played_uci text not null,
  explanation text not null,
  model text not null default 'groq',
  created_at timestamptz not null default now()
);

-- Enable Row Level Security with permissive personal-use policies
-- (If you later add multi-user auth, scope policies to auth.uid())
alter table public.patterns enable row level security;
alter table public.puzzles enable row level security;
alter table public.review_states enable row level security;
alter table public.ai_explanations enable row level security;

drop policy if exists "public read patterns" on public.patterns;
create policy "public read patterns" on public.patterns for select using (true);

drop policy if exists "public read puzzles" on public.puzzles;
create policy "public read puzzles" on public.puzzles for select using (true);

drop policy if exists "public rw review_states" on public.review_states;
create policy "public rw review_states" on public.review_states for all using (true) with check (true);

drop policy if exists "public rw ai_explanations" on public.ai_explanations;
create policy "public rw ai_explanations" on public.ai_explanations for all using (true) with check (true);
