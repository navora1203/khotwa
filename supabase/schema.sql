-- Khotwa — database schema for Supabase.
-- Run once in Supabase: SQL Editor → New query → paste this file → Run.
-- Every table has Row Level Security: a signed-in user can only read and write their own rows.

-- Profiles (one per user, created automatically on sign-up)
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  hide_from_board boolean not null default false,
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'));
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- A month of goals
create table if not exists public.months (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  ym text not null check (ym ~ '^\d{4}-\d{2}$'),
  start_day int not null default 1 check (start_day between 1 and 31),
  currency text not null default 'MAD',
  created_at timestamptz not null default now(),
  unique (user_id, ym)
);

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  month_id uuid not null references public.months (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) <= 60),
  icon text,
  sort int not null default 0
);

create table if not exists public.goals (
  id uuid primary key default gen_random_uuid(),
  month_id uuid not null references public.months (id) on delete cascade,
  category_id uuid not null references public.categories (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) <= 80),
  target numeric not null check (target > 0),
  unit text not null default '',
  kind text not null check (kind in ('action', 'result', 'money')),
  value numeric not null default 0 check (value >= 0),
  note text check (char_length(note) <= 300),
  sort int not null default 0,
  updated_at timestamptz not null default now()
);

-- One row per user per day: scores that draw the chart and count the streak
create table if not exists public.snapshots (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day date not null,
  exec real not null default 0,
  res real not null default 0,
  moved boolean not null default false,
  primary key (user_id, day)
);

create index if not exists categories_month_idx on public.categories (month_id);
create index if not exists goals_month_idx on public.goals (month_id);

-- Row Level Security
alter table public.profiles   enable row level security;
alter table public.months     enable row level security;
alter table public.categories enable row level security;
alter table public.goals      enable row level security;
alter table public.snapshots  enable row level security;

drop policy if exists "own profile" on public.profiles;
create policy "own profile" on public.profiles
  for all using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists "own months" on public.months;
create policy "own months" on public.months
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "own categories" on public.categories;
create policy "own categories" on public.categories
  for all using (user_id = auth.uid())
  with check (user_id = auth.uid() and exists (select 1 from public.months m where m.id = month_id and m.user_id = auth.uid()));

drop policy if exists "own goals" on public.goals;
create policy "own goals" on public.goals
  for all using (user_id = auth.uid())
  with check (user_id = auth.uid() and exists (select 1 from public.months m where m.id = month_id and m.user_id = auth.uid()));

drop policy if exists "own snapshots" on public.snapshots;
create policy "own snapshots" on public.snapshots
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Version 2 (daily, weekly and monthly goals): everything a person has is one JSON document.
-- The tables above are no longer used by the app.
create table if not exists public.kh_docs (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  doc jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.kh_docs enable row level security;
drop policy if exists "own doc" on public.kh_docs;
create policy "own doc" on public.kh_docs
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
