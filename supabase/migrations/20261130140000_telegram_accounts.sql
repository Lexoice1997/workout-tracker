-- Привязка Telegram-аккаунта к пользователю. Пишет только Edge Function tg-auth (service role):
-- если бы telegram_id лежал в profiles (там политика «own rows» на запись), любой мог бы вписать себе чужой id
-- и перехватывать вход владельца этого Telegram.
create table public.telegram_accounts (
  telegram_id bigint primary key,
  user_id     uuid not null unique references auth.users(id) on delete cascade,
  username    text,
  first_name  text,
  created_at  timestamptz not null default now()
);

alter table public.telegram_accounts enable row level security;

-- Читать — только свою привязку (экран «Ещё»). Политик на запись нет: insert/update/delete — только service role.
create policy "read own" on public.telegram_accounts for select to authenticated
  using ((select auth.uid()) = user_id);
