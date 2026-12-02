-- supabase/migrations/20261203160000_bot_meal_drafts.sql
-- Еда фото/текстом прямо в Telegram-бота: оценку ИИ держим черновиком, пока пользователь не нажмёт «Записать».
-- Пишет и читает только бот (service_role); черновик старше суток — мусор, бот чистит сам.
create table public.bot_meal_drafts (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  chat_id    bigint not null,
  source     text not null check (source in ('photo', 'manual')),
  payload    jsonb not null,  -- { title, items: MealItem[], notes }
  created_at timestamptz not null default now()
);
create index bot_meal_drafts_created_idx on public.bot_meal_drafts (created_at);
alter table public.bot_meal_drafts enable row level security; -- политик нет: только service_role
