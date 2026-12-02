-- supabase/migrations/20261203200000_ui_prefs.sql
-- Внешний вид (цвета, тема, язык) — в профиль, чтобы веб, PWA и Telegram Mini App выглядели одинаково.
-- Раньше жило только в localStorage, а у Telegram своё хранилище — настройки расходились.
-- { "primary": "standard", "secondary": "orange", "theme": "system" | "light" | "dark", "lang": "ru" | "en" | "uz" | "kaa" }
alter table public.profiles
  add column if not exists ui_prefs jsonb check (ui_prefs is null or jsonb_typeof(ui_prefs) = 'object');
