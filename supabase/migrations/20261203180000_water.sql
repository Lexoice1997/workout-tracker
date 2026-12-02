-- supabase/migrations/20261203180000_water.sql
-- Трекер воды: каждый стакан — строка (так «отменить последний» убирает именно его). Цель — в профиле, null — от веса.
create table public.water_logs (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  date       date not null,  -- локальная дата, не UTC
  ml         smallint not null check (ml between 50 and 2000),
  created_at timestamptz not null default now()
);
create index water_logs_user_date_idx on public.water_logs (user_id, date);

alter table public.water_logs enable row level security;
create policy "own rows" on public.water_logs for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

alter table public.profiles
  add column if not exists water_target_ml smallint check (water_target_ml between 500 and 6000);
