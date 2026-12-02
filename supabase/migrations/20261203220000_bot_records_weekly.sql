-- supabase/migrations/20261203220000_bot_records_weekly.sql
-- 1) Тренировку завершили (finished_at из null в значение) и Telegram привязан → Edge Function reminders
--    с событием workout_finished: она сама считает рекорды и поздравляет в боте.
--    Через базу, а не из приложения: сработает и для тренировки, досланной офлайн-очередью.
-- 2) Недельные итоги в бот по воскресеньям: свой переключатель и свой вид в журнале отправок.

alter table public.profiles
  add column if not exists notify_weekly boolean not null default true;

alter table public.notification_log drop constraint if exists notification_log_kind_check;
alter table public.notification_log
  add constraint notification_log_kind_check check (kind in ('workout', 'food', 'weekly'));

create function public.on_workout_finished()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.finished_at is null and new.finished_at is not null
     and exists (select 1 from public.telegram_links where user_id = new.user_id) then
    perform net.http_post(
      url := 'https://msecftduxfzbtgihsyem.supabase.co/functions/v1/reminders',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'reminders_cron_secret')
      ),
      body := jsonb_build_object('event', 'workout_finished', 'workout_id', new.id),
      timeout_milliseconds := 10000
    );
  end if;
  return new;
end;
$$;
revoke all on function public.on_workout_finished() from public, anon, authenticated;

create trigger workouts_finished_notify
  after update of finished_at on public.workouts
  for each row execute function public.on_workout_finished();
