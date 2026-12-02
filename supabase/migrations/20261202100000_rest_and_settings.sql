-- supabase/migrations/20261202100000_rest_and_settings.sql
-- Таймер отдыха (макет F) и настройки профиля (макет G).

-- Отдых после подхода — на упражнение в программе. null — по умолчанию из настроек, 0 — выключен.
alter table public.program_exercises
  add column rest_sec smallint check (rest_sec between 0 and 600);

-- Настройки пользователя: имя в профиле, отдых по умолчанию, вибрация в конце отдыха
alter table public.profiles
  add column display_name text check (char_length(display_name) <= 60),
  add column rest_default_sec smallint not null default 120 check (rest_default_sec between 0 and 600),
  add column rest_vibrate boolean not null default true;
