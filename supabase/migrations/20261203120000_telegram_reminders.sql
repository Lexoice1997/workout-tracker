-- supabase/migrations/20261203120000_telegram_reminders.sql
-- Напоминания в Telegram: «не был в зале» (в дни тренировок) и «не записал еду / не добрал белок».
-- Привязка: приложение просит одноразовый код → пользователь жмёт Start у бота с этим кодом → бот (service_role)
-- запоминает chat_id. Писать связку может только сервер: чужой chat_id себе не подставить.
-- Раз в час pg_cron дёргает Edge Function reminders; она сама смотрит, у кого сейчас нужный час по его поясу.

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

-- 1. Настройки — в профиль, пользователь меняет сам
alter table public.profiles
  add column if not exists notify_workout boolean not null default true,
  add column if not exists notify_food boolean not null default true,
  add column if not exists notify_workout_hour smallint not null default 18 check (notify_workout_hour between 0 and 23),
  add column if not exists notify_food_hour smallint not null default 21 check (notify_food_hour between 0 and 23);

-- 2. Связка с чатом бота: читать и отвязать — сам, привязать — только бот
create table public.telegram_links (
  user_id   uuid primary key references auth.users(id) on delete cascade,
  chat_id   bigint not null unique,
  lang      text not null default 'ru' check (lang in ('ru', 'en', 'uz', 'kaa')),
  linked_at timestamptz not null default now()
);
alter table public.telegram_links enable row level security;
create policy "own row read" on public.telegram_links for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "own row unlink" on public.telegram_links for delete to authenticated
  using ((select auth.uid()) = user_id);

-- 3. Одноразовые коды для /start: живут 15 минут, читает и гасит только бот
create table public.telegram_link_codes (
  code       text primary key,
  user_id    uuid not null references auth.users(id) on delete cascade,
  lang       text not null default 'ru' check (lang in ('ru', 'en', 'uz', 'kaa')),
  expires_at timestamptz not null default now() + interval '15 minutes'
);
alter table public.telegram_link_codes enable row level security; -- политик нет: только service_role

-- Код для ссылки t.me/<бот>?start=<код>. Старые коды пользователя и протухшие — удаляем
create function public.create_telegram_link_code(p_lang text default 'ru')
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  new_code text := encode(extensions.gen_random_bytes(12), 'hex'); -- 24 символа: Telegram разрешает до 64 [A-Za-z0-9_-]
begin
  if uid is null then
    raise exception 'not authenticated';
  end if;
  delete from public.telegram_link_codes where user_id = uid or expires_at < now();
  insert into public.telegram_link_codes (code, user_id, lang)
  values (new_code, uid, case when p_lang in ('ru', 'en', 'uz', 'kaa') then p_lang else 'ru' end);
  return new_code;
end;
$$;
revoke all on function public.create_telegram_link_code(text) from public, anon;
grant execute on function public.create_telegram_link_code(text) to authenticated;

-- 4. Что уже отправили сегодня: одно напоминание каждого вида в день
create table public.notification_log (
  user_id uuid not null references auth.users(id) on delete cascade,
  day     date not null,
  kind    text not null check (kind in ('workout', 'food')),
  sent_at timestamptz not null default now(),
  primary key (user_id, day, kind)
);
alter table public.notification_log enable row level security; -- политик нет: только service_role

-- 5. Служебные секреты (вебхук бота, cron) — в Vault, кладутся отдельно и не в git.
-- Edge Functions читают их этой функцией от service_role; клиентам она недоступна
create function public.app_secret(p_name text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select decrypted_secret from vault.decrypted_secrets
  where name = p_name and p_name in ('reminders_cron_secret', 'telegram_webhook_secret');
$$;
revoke all on function public.app_secret(text) from public, anon, authenticated;
grant execute on function public.app_secret(text) to service_role;

-- 6. Раз в час, в :00. Секрет — в Vault (кладётся отдельно, не в git): без него функция ответит 401
select cron.schedule(
  'telegram-reminders',
  '0 * * * *',
  $$
  select net.http_post(
    url := 'https://msecftduxfzbtgihsyem.supabase.co/functions/v1/reminders',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'reminders_cron_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
  $$
);
