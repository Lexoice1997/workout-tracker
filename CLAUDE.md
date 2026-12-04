# CLAUDE.md — правила проекта Workout Tracker

Дневник тренировок и питания: PWA + Telegram Mini App. Пиши код так, будто его завтра читает другой человек:
коротко, строго типизировано, с комментарием «почему», а не «что».

## Стек

| Слой | Что |
|---|---|
| Монорепо | Nx 24, pnpm |
| Фронтенд | Angular 22 (standalone, signals, zoneless-ready), @ngrx/signals, Tailwind, Dexie (офлайн) |
| Бэкенд | Supabase: Postgres + RLS, Auth, Edge Functions (Deno 2), pg_cron, Vault. Клиент — `shared/api` из auth-js + postgrest-js + functions-js (без Realtime/Storage) |
| ИИ | Claude API из Edge Functions (`@anthropic-ai/sdk`), по умолчанию `claude-haiku-5-5` |
| Деплой | Cloudflare Workers (статика), Supabase (функции) |

## Команды

```bash
pnpm install
pnpm exec nx serve web                                   # dev-сервер
pnpm exec nx run-many -t lint test build --exclude web-e2e   # то же, что CI
pnpm exec nx test domain                                 # бизнес-логика
pnpm exec steiger apps/web/src                           # архитектура FSD
deno check --node-modules-dir=none supabase/functions/*/index.ts   # Edge Functions
deno test --node-modules-dir=none --allow-env supabase/functions/   # тесты функций
SUPABASE_URL=https://<ref>.supabase.co bash supabase/smoke.sh   # смоук прода
```

**Полные проверки гоняет CI, а не ты.** Не запускай `lint` / `test` / `build` / `steiger` целиком перед каждым коммитом:
коммить, пушь и смотри результат CI. Красный — чини следующим коммитом.
Локально — только точечно и когда это реально нужно: `nx test domain` при правке формул в `libs/domain`,
сборка — если меняешь роуты, конфиг сборки или сомневаешься в типах шаблона. Новых предупреждений линтера не добавлять.

## Структура

```
apps/web/src/          Angular-приложение, Feature-Sliced Design
  app/                 корень: роуты, guards, layout (shell), конфиг
  pages/               экраны: <name>/ui/<name>.page.ts, model/<name>.store.ts, api/ — если нужно только странице
  widgets/             крупные блоки из нескольких сущностей (goal-chart, app-nav)
  features/            действия пользователя: формы, пикеры (log-meal, edit-slot, …)
  entities/            сущности: api/ (репозитории), model/ (типы, сторы), lib/ (мапперы)
  shared/              без бизнес-смысла: ui/ (кнопки, шторка), lib/, api/ (supabase-клиент), i18n/, config/
apps/web-e2e/          Playwright (в CI не гоняется — нужен живой бэкенд)
libs/domain/           @tracker/domain — чистый TS: прогрессия, e1RM, питание, недели, советы. Без Angular и Supabase
libs/i18n/             @tracker/i18n — словари ru·en·uz·kaa, перевод каталога, translate() без состояния (общие с RN)
libs/design-tokens/    @tracker/design-tokens — цвета, скругления, шрифты (TS → generated/tokens.css для Tailwind; RN читает TS)
libs/db-types/         @tracker/db-types — типы БД (supabase gen types / правка руками)
docs/                  design-system.md (токены, скриншоты, a11y), react-native.md (план мобильного приложения)
supabase/migrations/   SQL-миграции, по файлу на изменение
supabase/functions/    Edge Functions, по папке на функцию
```

### Правила импорта (FSD, проверяет steiger)

- Слой импортирует только **нижние**: `app → pages → widgets → features → entities → shared`.
- Между слайсами одного слоя импортов нет (`features/a` не знает про `features/b`).
- Снаружи слайса — только через его `index.ts` (public API). `@web/shared/config`, а не `@web/shared/config/environment`.
- Внутри приложения — алиасы `@web/*`, `@tracker/domain`, `@tracker/i18n`, `@tracker/db-types`; относительные пути — только внутри своего слайса.
- Формула, которую можно проверить тестом, живёт в `libs/domain`, а не в компоненте или сторе.

## Именование

| Что | Как |
|---|---|
| Файлы | `kebab-case`: `meal-form.ts`, `nutrition.page.ts`, `nutrition.store.ts`, `meal.repository.ts`, `meal.types.ts`, `*.spec.ts` |
| Первая строка файла | комментарий с путём и назначением: `// apps/web/src/... — что это и зачем` |
| Компоненты | селектор `app-…` (фичи, страницы), `ui-…` (shared/ui); класс без суффикса Component: `MealForm`, `NutritionPage`, `UiSheet` |
| Outputs | не имена DOM-событий: `dismiss`, а не `cancel`; `save`, `remove`, `estimated` |
| Сторы | `XxxStore` (signalStore), методы — глаголы: `openMenu`, `save`, `shiftDay` |
| Репозитории | `abstract class XxxRepository` + `SupabaseXxxRepository`; UI знает только абстракцию |
| БД | `snake_case`, таблицы во множественном числе; в TS — `camelCase` через мапперы |

## Angular

- Только standalone, `inject()`, `input()` / `output()` / `computed()` / `signal()`.
- OnPush в Angular 22 — по умолчанию: `changeDetection` не указывать. `ChangeDetectionStrategy.Eager` — только осознанно, с комментарием «почему» (`Default` — deprecated).
- Шаблоны — встроенный control flow: `@if`, `@for (… ; track …)`, `@switch`, `@let`. Без `*ngIf` / `NgModule`.
- Состояние экрана — `signalStore` из `@ngrx/signals`, в `providers` страницы (живёт, пока открыт экран).
  Асинхронные потоки — `rxMethod` + `switchMap` (новый запрос отменяет старый), ошибки ловить **внутри** `switchMap`.
- Строгие типы: без `any`, без `!` там, где можно сузить тип. `readonly` у полей интерфейсов.
- Шаблон — отдельный файл рядом с компонентом: `meal-form.ts` + `meal-form.html` (`templateUrl`), первая строка — `<!-- путь — шаблон … -->`.
  Классы Tailwind пишутся прямо в `.html`; набор, который выбирается в коде, — `computed()` или поле класса, не строковая константа с `${}`.
- Нижние шторки — только `UiSheet` (`shared/ui/sheet`): фокус, Esc, фон и блокировка прокрутки уже внутри.

## UI и доступность

- Mobile-first: проверяй на 390 px. Тап-цели ≥ 44 px (`h-11`, `size-11`).
- Верх экрана — с `var(--app-top,0px)`: в Telegram на телефоне приложение во весь экран, сверху его кнопки и статус-бар
  (`pt-[calc(1.5rem+var(--app-top,0px))]` у `<main>` и sticky-шапок). Значение ставит `app/telegram-chrome.ts`, вне Telegram — 0.
- **Дизайн-токены** — `libs/design-tokens/src/tokens.ts` (общие с будущим React Native), правила — `docs/design-system.md`.
  Цвета — по роли (`bg-surface`, `text-muted`, `bg-accent`, `text-on-accent`, `bg-good-bg`, `bg-warm-soft`…), темы работают через них.
  Скругления — `rounded-card/tile/inset/control/chip/icon/field`, шрифт — `text-micro/label/caption/body/title/…`.
  Новых `text-[Npx]`, `rounded-[Npx]`, палитр Tailwind (`stone-*`, `red-*`, `amber-*`…) и `bg-white` не добавлять: нужен новый размер — токен в `tokens.ts` + `nx run design-tokens:css`.
  Хардкод цвета — только бренд чужого сервиса: Telegram `#2AABEE` (иконки), под белым текстом — `#1478B8`; YouTube `#CC0000` (контраст ≥ 4.5).
- Иконки — inline SVG с `aria-hidden="true"`; у кнопки-иконки — `aria-label`.
- Переключатель — `role="switch"` + `aria-checked`; выбор из вариантов — `role="radiogroup"` / `role="radio"`.
- Ошибки — `role="alert"`, прогресс — `role="status"`.
- `aria-label` не должен прятать видимый текст: имя = видимое + `<span class="sr-only">` с пояснением. Проверяет `a11y.spec.ts` (axe, WCAG AA) в CI.

## i18n (ru · en · uz · kaa)

- Любая строка интерфейса — через `t('key')` / `{{ 'key' | t }}` из `@web/shared/i18n`. Словари — `libs/i18n/src/locales`, русский (`ru`) — эталон.
- Новый ключ добавляешь **во все четыре** словаря: тип `Translation<typeof ru>` не скомпилируется без него, тест `libs/i18n/src/dictionary.spec.ts` сверит ключи и плейсхолдеры.
- Числовые строки — `Plural` (`{ one, few, many, other }`), число передаётся как `n`.
- Не звать `t()` на верхнем уровне модуля — словарь грузится после импорта. В константах держи `TKey`.
- Тексты из базы (каталог упражнений, шаблоны) переводит `tc()` в мапперах.

## Даты и время

- Дата дня — `IsoDate` (`'YYYY-MM-DD'`) в поясе пользователя: `todayLocal()` из `@tracker/domain`. Никогда `new Date().toISOString().slice(0, 10)` для «сегодня».
- Арифметика дат — `addDays` / `addMonths` / … из `@tracker/domain` (`libs/domain/src/date`, UTC-полночь, без сдвигов на час).
- На сервере день считается по `profiles.timezone` (по умолчанию `Asia/Tashkent`).

## База (Supabase)

- **RLS на каждой таблице.** Пользовательские данные — политика `own rows` по `auth.uid()`.
- Таблицы, которые пишет только сервер (`ai_usage`, `weekly_reports`, `telegram_links`, `notification_log`), — без политик записи; пишут Edge Functions от `service_role` или `security definer`-функции с `revoke … from public, anon`.
- Миграция = файл `supabase/migrations/<yyyymmddhhmmss>_<name>.sql` в git + применение к проду (Supabase MCP `apply_migration` или SQL Editor). Одно без другого не бывает.
- ⚠️ История миграций в базе расходится с именами файлов (версии применения ≠ имена). Не запускать `supabase db push` без `supabase migration repair`.
- Поменял схему — обнови `libs/db-types/src/database.types.ts`.
- Секреты: внешние ключи (`ANTHROPIC_API_KEY`, `TELEGRAM_BOT_TOKEN`) — в секретах Edge Functions; внутренние (вебхук, cron) — в Vault, читаются `app_secret()`. В git — никогда.

## Edge Functions

- Deno 2, импорты `npm:pkg@точная-версия`. Одна функция — одна папка, `index.ts`, комментарий-шапка с контрактом запроса/ответа.
- `verify_jwt = false` в `config.toml`, авторизация внутри: `admin.auth.getUser(jwt)` (пользователь) или секрет в заголовке (cron, вебхук).
- Ответ об ошибке — JSON `{ error, code }`; клиент ветвится по `code`, текст пользователю — из i18n.
- Ничего, что стоит денег (Claude API), без лимита: см. `consume_ai_quota` / `release_ai_quota`.
- Сравнение секретов — `secretMatches()` из `_shared/safe-equal.ts`, не `===` (время ответа выдаёт секрет; пустой секрет не пускает).
- Логика, от которой зависит доступ (подпись, секреты, лимиты), — в отдельном модуле с `*.test.ts` (`deno test`, CI).
- **Рантайм Supabase ≠ Deno.** `deno check` и тесты не гарантируют старт: npm-SDK (Sentry и др.) может падать при загрузке.
  Внешние сервисы — через `fetch`. Новая функция → строка в `PROBES` (`supabase/smoke.sh`), иначе смоук упадёт.
  Смоук гоняется после деплоя (упал → автооткат к прошлому коммиту) и каждый час (`smoke-functions.yml`).
- Вход — `serve('<имя>', handler)` из `_shared/sentry.ts`, не `Deno.serve`: исключения и ответы 5xx уходят в Sentry
  (секрет `SENTRY_DSN`; нет — выключено). Тело запроса и ответа в Sentry не шлём.

## ИИ

- Модель — `Deno.env ANTHROPIC_MODEL ?? 'claude-haiku-5-5'`. `fallbacks` — только для Opus/Sonnet/Fable (у Haiku его нет → 400).
- Ответ — structured outputs (`output_config.format`), без парсинга свободного текста. Читать блоки по `type`, проверять `stop_reason`.
- **Цифры считает код, ИИ пишет текст.** Факты (рекорды, объём, белок) — из `libs/domain`, в промпт идут только они.
- То, что можно посчитать формулой (советы после тренировки), — без ИИ.
- Лимиты: владельцу (`OWNER_USER_ID` / `MCP_USER_ID`) без лимита, остальным — 2 фото и 10 текстов в день; недельный отчёт — один на неделю.

## Тесты

- Любая новая логика в `libs/domain` — со spec (vitest), по одному `it` на правило, названия по-русски.
- UI-компоненты проверяем глазами (Playwright-скриншот на 390 px) — юнит-тесты разметки не пишем.
- **Скриншот-тесты** (`apps/web-e2e/visual`, job `visual` в CI): 7 экранов и 6 шторок × 2 темы на заглушках API. Эталоны снимает только CI
  (docker Playwright) — локальные снимки не коммитить. Поменял вид осознанно → запусти workflow `visual-baselines.yml`
  (`gh api -X POST repos/lexoice1997/workout-tracker/actions/workflows/visual-baselines.yml/dispatches -f ref=main`),
  он закоммитит новые PNG в ветку; потом `git pull`. Новый экран → строка в `SCREENS` (шторка — в `SHEETS`, файл `scenarios.ts`), данные — в `mock-api.ts`. Подробно — `docs/design-system.md`.
- **Lighthouse** (`apps/web-e2e/lighthouse/run.mjs`, та же job): холодная загрузка `/login`, пороги perf 85 · a11y 95 · best practices 90 · SEO 80.
  Упал — отчёт в артефакте `lighthouse`. Чаще всего виноват рост стартового бандла (бюджет 550 kB в `project.json`; сейчас ~500 kB).

## Git и CI/CD

- Коммиты — Conventional Commits по-русски: `feat(nutrition): …`, `fix(workout): …`, `refactor(…)`, тело — список изменений.
- Работа в ветке → fast-forward в `main` → CI проверяет. Упал — чинишь сразу, следующим коммитом.
- **CI** (`.github/workflows/ci.yml`, push в `main` и PR; ветки сами не проверяются — они сразу уходят в `main`): lint · test · build · steiger, `deno check` и `deno test` функций.
- **CD фронтенда**: Cloudflare Workers Builds собирает и выкатывает каждый push в `main` (настроено в Cloudflare).
  Команда сборки — `pnpm exec nx run web:deploy-build` (`apps/web/scripts/deploy-build.sh`): прод-сборка + source maps в Sentry
  (переменная `SENTRY_AUTH_TOKEN` в Cloudflare Builds; без неё карты пропускаются). Карты в `dist` не остаются.
- **CD функций** (`deploy-functions.yml`): push в `main` с изменениями в `supabase/functions/**` → `supabase functions deploy`. Нужен секрет репозитория `SUPABASE_ACCESS_TOKEN`.
- Миграции — вручную (см. «База»).
