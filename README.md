# Workout Tracker

Дневник тренировок и питания: программа с автопрогрессией, запись подходов офлайн, еда по фото через ИИ,
недельные отчёты и напоминания в Telegram. Работает как PWA и как Telegram Mini App, на ru / en / uz / kaa.

## Быстрый старт

```bash
pnpm install
pnpm exec nx serve web
```

Приложение ходит в Supabase из `apps/web/src/shared/config/environment.ts` (публичный ключ, данные защищает RLS).

## Что где

| Папка | Что |
|---|---|
| `apps/web` | Angular 22, Feature-Sliced Design |
| `libs/domain` | бизнес-логика без фреймворков: прогрессия, e1RM, питание, советы, недельные факты |
| `libs/db-types` | типы базы |
| `supabase/migrations` | схема и RLS |
| `supabase/functions` | Edge Functions: `estimate-meal`, `weekly-report`, `telegram-bot`, `reminders`, `meal-mcp`, `delete-account` |

## Проверки

```bash
pnpm exec nx run-many -t lint test build --exclude web-e2e
pnpm exec steiger apps/web/src
```

Правила кода, архитектуры, БД и деплоя — в [CLAUDE.md](./CLAUDE.md).
