-- supabase/migrations/20261203100000_ai_quota_and_reports.sql
-- ИИ в приложении: дневные лимиты на оценку еды и недельные отчёты.
-- Пишут сюда только Edge Functions (service_role): пользователь видит свои строки, но не может их подделать.

-- 1. Счётчик запросов к ИИ за день (день — по поясу пользователя, считает функция)
create table public.ai_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  day     date not null,
  kind    text not null check (kind in ('meal_photo', 'meal_text')),
  count   integer not null default 0 check (count >= 0),
  primary key (user_id, day, kind)
);

alter table public.ai_usage enable row level security;
create policy "own rows read" on public.ai_usage for select to authenticated
  using ((select auth.uid()) = user_id);

-- Атомарно занять одну попытку. p_limit null — без лимита (владелец).
-- true — можно звать ИИ, false — лимит на сегодня исчерпан.
create function public.consume_ai_quota(p_user uuid, p_day date, p_kind text, p_limit integer)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  used integer;
begin
  insert into public.ai_usage as u (user_id, day, kind, count)
  values (p_user, p_day, p_kind, 1)
  on conflict (user_id, day, kind) do update
    set count = u.count + 1
    where p_limit is null or u.count < p_limit
  returning count into used;
  -- конфликт и where не прошёл → строка не вернулась → лимит исчерпан
  return used is not null and (p_limit is null or used <= p_limit);
end;
$$;

-- Вернуть попытку, если ИИ упал: ошибка Anthropic не должна съедать лимит
create function public.release_ai_quota(p_user uuid, p_day date, p_kind text)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.ai_usage set count = greatest(count - 1, 0)
  where user_id = p_user and day = p_day and kind = p_kind;
$$;

revoke all on function public.consume_ai_quota(uuid, date, text, integer) from public, anon, authenticated;
revoke all on function public.release_ai_quota(uuid, date, text) from public, anon, authenticated;
grant execute on function public.consume_ai_quota(uuid, date, text, integer) to service_role;
grant execute on function public.release_ai_quota(uuid, date, text) to service_role;

-- 2. Недельный отчёт: факты считает приложение, текст пишет ИИ. Один отчёт на неделю.
create table public.weekly_reports (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  week_start date not null,                 -- понедельник недели отчёта
  status     text not null default 'pending' check (status in ('pending', 'ready', 'failed')),
  facts      jsonb not null,                -- цифры недели (что считало приложение)
  body       jsonb,                         -- { good: [], improve: [], plan: [], summary } от ИИ
  lang       text not null default 'ru' check (lang in ('ru', 'en', 'uz', 'kaa')),
  model      text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, week_start)
);

alter table public.weekly_reports enable row level security;
create policy "own rows read" on public.weekly_reports for select to authenticated
  using ((select auth.uid()) = user_id);

create trigger weekly_reports_updated_at before update on public.weekly_reports
  for each row execute procedure extensions.moddatetime (updated_at);
