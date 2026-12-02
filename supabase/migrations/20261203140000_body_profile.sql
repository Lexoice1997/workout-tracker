-- supabase/migrations/20261203140000_body_profile.sql
-- Данные для калькулятора нормы калорий и белка (Миффлин — Сан Жеор). Вес берём из замеров (body_metrics).
alter table public.profiles
  add column if not exists sex text check (sex in ('male', 'female')),
  add column if not exists birth_year smallint check (birth_year between 1920 and 2015),
  add column if not exists height_cm smallint check (height_cm between 130 and 230),
  add column if not exists activity text check (activity in ('low', 'light', 'moderate', 'high'));
