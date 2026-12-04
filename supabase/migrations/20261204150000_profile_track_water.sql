-- supabase/migrations/20261204150000_profile_track_water.sql — учёт воды можно выключить в настройках.
-- Флаг в профиле, а не в localStorage: выключил на телефоне — пропало и в Telegram на компьютере.
-- default true — у нынешних пользователей вода остаётся, как была. RLS профиля (own rows) уже покрывает колонку.
alter table public.profiles add column if not exists track_water boolean not null default true;
