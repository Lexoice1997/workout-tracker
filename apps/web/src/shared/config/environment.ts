// apps/web/src/shared/config/environment.ts
// Ключ публичный (publishable/anon): данные защищает RLS, а не секретность ключа.
// НИКОГДА не клади сюда service_role / secret key.
export const environment = {
  supabaseUrl: 'https://msecftduxfzbtgihsyem.supabase.co',
  supabaseKey: 'sb_publishable_pSSYJ8QtMxJfPOHoSOdLMw_KMXk2ckv',
  /** Бот напоминаний: t.me/<telegramBot>?start=<код> */
  telegramBot: 'heavy_workout_bot',
  /** DSN Sentry — публичный по замыслу: позволяет только отправлять события */
  sentryDsn: 'https://ab590c405e31fdd1dc7820154bb5e1e6@o4512537314459648.ingest.de.sentry.io/4512537325731920',
} as const;
