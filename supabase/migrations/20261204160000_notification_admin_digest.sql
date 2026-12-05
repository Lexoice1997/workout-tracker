-- supabase/migrations/20261204160000_notification_admin_digest.sql — сводка владельцу по воскресеньям (reminders).
-- Новый вид в журнале отправок: одна сводка в неделю, даже если cron сработает дважды.
alter table public.notification_log drop constraint if exists notification_log_kind_check;
alter table public.notification_log
  add constraint notification_log_kind_check check (kind in ('workout', 'food', 'weekly', 'admin'));
