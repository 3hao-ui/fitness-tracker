-- CaliFit Tracker Supabase Sync Schema (Idempotent & Row-Level Security Enabled)
-- Safe to re-run in the Supabase SQL Editor.

-- 1. user_profiles
create table if not exists public.user_profiles (
  id text not null,
  user_id uuid references auth.users(id) on delete cascade not null,
  updated_at bigint not null,
  deleted_at bigint,
  payload jsonb not null,
  primary key (user_id, id)
);

create index if not exists idx_user_profiles_user_updated
  on public.user_profiles (user_id, updated_at);

alter table public.user_profiles enable row level security;

drop policy if exists "user_profiles_owner_all" on public.user_profiles;
create policy "user_profiles_owner_all"
  on public.user_profiles
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 2. meal_logs
create table if not exists public.meal_logs (
  id text not null,
  user_id uuid references auth.users(id) on delete cascade not null,
  updated_at bigint not null,
  deleted_at bigint,
  payload jsonb not null,
  primary key (user_id, id)
);

create index if not exists idx_meal_logs_user_updated
  on public.meal_logs (user_id, updated_at);

alter table public.meal_logs enable row level security;

drop policy if exists "meal_logs_owner_all" on public.meal_logs;
create policy "meal_logs_owner_all"
  on public.meal_logs
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 3. favorite_foods
create table if not exists public.favorite_foods (
  id text not null,
  user_id uuid references auth.users(id) on delete cascade not null,
  updated_at bigint not null,
  deleted_at bigint,
  payload jsonb not null,
  primary key (user_id, id)
);

create index if not exists idx_favorite_foods_user_updated
  on public.favorite_foods (user_id, updated_at);

alter table public.favorite_foods enable row level security;

drop policy if exists "favorite_foods_owner_all" on public.favorite_foods;
create policy "favorite_foods_owner_all"
  on public.favorite_foods
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 4. workout_logs
create table if not exists public.workout_logs (
  id text not null,
  user_id uuid references auth.users(id) on delete cascade not null,
  updated_at bigint not null,
  deleted_at bigint,
  payload jsonb not null,
  primary key (user_id, id)
);

create index if not exists idx_workout_logs_user_updated
  on public.workout_logs (user_id, updated_at);

alter table public.workout_logs enable row level security;

drop policy if exists "workout_logs_owner_all" on public.workout_logs;
create policy "workout_logs_owner_all"
  on public.workout_logs
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 5. weight_logs
create table if not exists public.weight_logs (
  id text not null,
  user_id uuid references auth.users(id) on delete cascade not null,
  updated_at bigint not null,
  deleted_at bigint,
  payload jsonb not null,
  primary key (user_id, id)
);

create index if not exists idx_weight_logs_user_updated
  on public.weight_logs (user_id, updated_at);

alter table public.weight_logs enable row level security;

drop policy if exists "weight_logs_owner_all" on public.weight_logs;
create policy "weight_logs_owner_all"
  on public.weight_logs
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 6. daily_status
create table if not exists public.daily_status (
  id text not null,
  user_id uuid references auth.users(id) on delete cascade not null,
  updated_at bigint not null,
  deleted_at bigint,
  payload jsonb not null,
  primary key (user_id, id)
);

create index if not exists idx_daily_status_user_updated
  on public.daily_status (user_id, updated_at);

alter table public.daily_status enable row level security;

drop policy if exists "daily_status_owner_all" on public.daily_status;
create policy "daily_status_owner_all"
  on public.daily_status
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 7. workout_templates
create table if not exists public.workout_templates (
  id text not null,
  user_id uuid references auth.users(id) on delete cascade not null,
  updated_at bigint not null,
  deleted_at bigint,
  payload jsonb not null,
  primary key (user_id, id)
);

create index if not exists idx_workout_templates_user_updated
  on public.workout_templates (user_id, updated_at);

alter table public.workout_templates enable row level security;

drop policy if exists "workout_templates_owner_all" on public.workout_templates;
create policy "workout_templates_owner_all"
  on public.workout_templates
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 8. body_measurements (numeric measurements only; localPhotos stripped client-side)
create table if not exists public.body_measurements (
  id text not null,
  user_id uuid references auth.users(id) on delete cascade not null,
  updated_at bigint not null,
  deleted_at bigint,
  payload jsonb not null,
  primary key (user_id, id)
);

create index if not exists idx_body_measurements_user_updated
  on public.body_measurements (user_id, updated_at);

alter table public.body_measurements enable row level security;

drop policy if exists "body_measurements_owner_all" on public.body_measurements;
create policy "body_measurements_owner_all"
  on public.body_measurements
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
