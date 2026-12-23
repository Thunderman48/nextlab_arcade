-- The shared leaderboard for nextlab_arcade.
-- Run this once in the Supabase dashboard: SQL Editor → New query → paste → Run.

-- One row per finished game: who, how many points, which game.
create table if not exists public.scores (
  id bigint generated always as identity primary key,
  name text not null check (char_length(name) between 1 and 8),
  points integer not null check (points between 0 and 20000),
  game text not null default '' check (char_length(game) <= 40),
  created_at timestamptz not null default now()
);

-- Anyone with the publishable key may add a score and read scores. Nobody can change or delete them
-- (only you, from the dashboard).
alter table public.scores enable row level security;
drop policy if exists "add a score" on public.scores;
create policy "add a score" on public.scores for insert to anon with check (true);
drop policy if exists "read scores" on public.scores;
create policy "read scores" on public.scores for select to anon using (true);
grant insert, select on public.scores to anon;

-- Total points per nickname, best first: what the arcade shows.
create or replace view public.leaderboard with (security_invoker = true) as
  select name, sum(points)::integer as points
  from public.scores
  group by name
  order by points desc, name;
grant select on public.leaderboard to anon;

-- To wipe the board (for example after testing, or each festival day):
--   truncate public.scores;
