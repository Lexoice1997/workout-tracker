-- supabase/migrations/20261204100000_telegram_login.sql — вход через Telegram возвращается.
-- telegram_accounts: в проде таблица осталась (миграция drop не применялась) — create if not exists приводит git к проду.
-- telegram_login_requests: вход через бота в браузере и мобильном приложении (одноразовый запрос на 5 минут).
create table if not exists public.telegram_accounts (
  telegram_id bigint primary key,
  user_id     uuid not null unique references auth.users(id) on delete cascade,
  username    text,
  first_name  text,
  created_at  timestamptz not null default now()
);
alter table public.telegram_accounts enable row level security;
-- читать — только свою привязку; писать — только сервер (service role): иначе можно вписать себе чужой Telegram
drop policy if exists "read own" on public.telegram_accounts;
create policy "read own" on public.telegram_accounts for select to authenticated
  using ((select auth.uid()) = user_id);

create table if not exists public.telegram_login_requests (
  id          uuid primary key default gen_random_uuid(), -- в ссылке на бота: t.me/<bot>?start=login_<id без дефисов>
  poll_hash   text not null,                              -- sha256 секрета, который знает только браузер, начавший вход
  code        text not null,                              -- 4 цифры: на экране входа и в боте — сверить глазами
  status      text not null default 'pending' check (status in ('pending', 'approved', 'used')),
  user_id     uuid references auth.users(id) on delete cascade,
  telegram_id bigint,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null default now() + interval '5 minutes'
);
alter table public.telegram_login_requests enable row level security;
-- политик нет: читает и пишет только Edge Functions (tg-auth, telegram-bot) от service role
create index if not exists telegram_login_requests_expires on public.telegram_login_requests (expires_at);
