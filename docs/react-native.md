# React Native: что уже общее и как переносить

План для мобильного приложения (Expo + React Native) в этом же монорепо. Делать рефакторинг «впрок» не стали:
общий слой вынесем, когда появится второй потребитель, по шагам ниже.

## Уже готово к переиспользованию

| Библиотека | Что | В RN |
|---|---|---|
| `@tracker/domain` | прогрессия, e1RM, питание, недели, советы — чистый TS со spec | импорт как есть |
| `@tracker/db-types` | типы таблиц и RPC Supabase | импорт как есть |
| `@tracker/i18n` | словари ru · en · uz · kaa, перевод каталога, `translate(dict, rules, key)` и `translateContent()` без состояния | свой «текущий язык» (React context) поверх `loadDictionary()` |
| `@tracker/design-tokens` | цвета (light/dark), палитры пользователя, скругления, шрифты, контраст | `colors.surface[scheme]`, подробно — `design-system.md` |

## Что пока живёт в вебе и почему

| Код | Где | Что мешает RN |
|---|---|---|
| Репозитории (`abstract class` + `Supabase*`) | `apps/web/src/entities/*/api` | `inject()` / `@Injectable` и `t()` / `tc()` в мапперах |
| Клиент Supabase | `apps/web/src/shared/api/supabase.client.ts` | `localStorage` как хранилище сессии, `detectSessionInUrl` |
| Офлайн-очередь | `entities/workout/api/offline`, `shared/lib/outbox` | Dexie = IndexedDB, в RN его нет |

## Шаги, когда начнём RN

1. ~~`libs/i18n`~~ — готово: словари и `translate()` / `translateContent()` в либе, веб держит свой «текущий язык» в `shared/i18n`.
2. **`libs/api`** — мапперы `row → модель` и запросы как функции от клиента:
   `activeGoals(sb: Supabase, tr: Translator): Promise<GoalItem[]>`. Без Angular. Веб-репозиторий станет тонкой обёрткой
   (`inject(SUPABASE)` → вызов функции), абстракции `XxxRepository` остаются для UI.
3. **Клиент** — та же сборка из auth-js + postgrest-js + functions-js, хранилище сессии параметром:
   веб — `localStorage`, RN — `expo-secure-store` (ключ сессии ≤ 2 KB → чанкование) и `detectSessionInUrl: false`.
4. **Офлайн** — интерфейс `OutboxStore { add, update, first, delete, count }` в `libs/api`;
   веб — Dexie, RN — `expo-sqlite`. Логика досылки (порядок, «сервер отказал → стоп») — общая.
5. **Edge Functions** не меняются: контракт `{ error, code }`, клиент ветвится по `code`.

## Подводные камни

- **Telegram Mini App** остаётся только в вебе: `app/telegram-chrome.ts`, вход через initData — в RN свой вход (OAuth / magic link deep link).
- **Даты** — `todayLocal()`, `addDays()`, `addMonths()` уже в `@tracker/domain` (`libs/domain/src/date`): второй реализации «сегодня» не заводить.
- **Шрифты** — Manrope и Unbounded variable; в RN грузить статические начертания (`expo-font`), `fontWeight` по ним.
- **`letterSpacing`** в RN абсолютный: `tracking.label * fontSize.label`.
- **Тени и blur** не токенизированы — в RN `elevation`/`shadow*` подбирать отдельно.
- **Лимиты ИИ** считает сервер — клиенту RN ничего дублировать не нужно.
