# Дизайн-система Workout Tracker

Один вид для веба (Angular) и будущего мобильного приложения (React Native).

## Токены

Источник правды — `libs/design-tokens/src/tokens.ts` и `palettes.ts` (`@tracker/design-tokens`): чистые данные, без фреймворков.

```
tokens.ts ──► nx run design-tokens:css ──► generated/tokens.css ──► apps/web/src/styles.css (Tailwind @theme)
    └──────────────────────────────────────────────────────────────► React Native: import { colors, radius } …
```

Поменял значение → `pnpm exec nx run design-tokens:css` → закоммить оба файла. Забыл — упадёт `nx test design-tokens`.

### Цвета — по роли, не по оттенку

| Токен | Класс | Где |
|---|---|---|
| `bg` | `bg-bg` | фон экрана |
| `surface` / `surface2` | `bg-surface` / `bg-surface-2` | карточка / вложенный блок, поле |
| `ink` / `muted` | `text-ink` / `text-muted` | основной / вторичный текст |
| `line` | `border-line` | рамки, разделители |
| `accent` + `onAccent` | `bg-accent text-on-accent` | главная кнопка, активное |
| `accentText` | `text-accent-text` | акцентный текст на surface |
| `soft` | `bg-soft` | выбранный вариант |
| `warm` / `warmSoft` / `warmText` | `bg-warm` / `bg-warm-soft` / `text-warm-text` | второй цвет: заливки / фон предупреждения / текст |
| `danger` / `dangerSoft` | `text-danger` / `bg-danger-soft` | удаление, ошибки |
| `goodBg` / `goodLabel` / `goodText` | `bg-good-bg` … | успех |
| `track`, `scrim`, `water` | `bg-track`, `bg-scrim`, `text-water` | дорожка прогресса, затемнение, вода |

Каждый — пара `light` / `dark`. Основной (`accent`…`soft`) и дополнительный (`warm`, `warmSoft`, `warmText`) цвет пользователь
выбирает из наборов `palettes.ts`; веб ставит их через `shared/lib/palette.ts`.

**Контраст.** Текст — только «текстовыми» токенами: `ink`, `muted`, `accent-text`, `warm-text`, `danger`, `on-accent(-muted)`,
`good-label`. Заливочные (`accent`, `warm`, `water`) под текст не ставим без пары `on-*`. Каждая пара во всех наборах и обеих
темах держит ≥ 4.5:1 — проверяет `palettes.spec.ts`; новый набор с плохим контрастом не пройдёт CI. Посчитать: `contrast(a, b)`.

Палитры Tailwind (`stone-*`, `red-*`, `amber-*`…) и `bg-white` не используем: они не знают про тёмную тему.
Хардкод цвета — только бренд чужого сервиса: Telegram `#2AABEE` (иконки), под белым текстом `#1478B8`; YouTube `#CC0000`.

### Скругления

| Класс | px | Роль |
|---|---|---|
| `rounded-field` | 10 | поле ввода внутри карточки (кг, повторы) |
| `rounded-icon` | 11 | плашка с иконкой `size-9` |
| `rounded-chip` | 12 | компактная кнопка `h-9` / `size-10`, бейдж |
| `rounded-control` | 14 | кнопка, вариант выбора, сегмент |
| `rounded-inset` | 16 | вложенный блок, поле формы |
| `rounded-tile` | 18 | большая кнопка `h-14`, плитка, всплывашка |
| `rounded-card` | 20 | карточка экрана |
| `rounded-hero` | 24 | главный баннер |
| `rounded-full` | — | пилюли, аватары, круглые кнопки |

### Типографика

Manrope — текст, Unbounded (`font-display`) — крупные цифры и заголовки экранов.

| Класс | px | Роль |
|---|---|---|
| `text-micro` | 10 | подписи осей, бейджи |
| `text-label` + `uppercase tracking-label` | 11 | ПОДПИСЬ СЕКЦИИ |
| `text-caption` | 13 | вторичный текст, подсказки |
| `text-body` | 15 | основной текст в карточках |
| `text-title` | 17 | заголовок карточки |
| `text-headline` / `text-display-sm` / `text-display` | 22 / 26 / 28 | заголовки экранов (`font-display`) |
| `text-hero` / `text-hero-lg` | 40 / 44 | крупная цифра |

Стандартные `text-xs … text-5xl` Tailwind тоже в ходу; новых `text-[Npx]` и `rounded-[Npx]` не добавлять — нужен новый
размер → новый токен в `tokens.ts`.

### Остальное

- Тап-цель ≥ 44 px (`minTapTarget`; `h-11`, `size-11`). Отступы — шкала Tailwind (`p-4`, `gap-3`), шаг 4 px.
- Иконки — inline SVG 24×24, `stroke="currentColor"`, `aria-hidden="true"`.
- Верх экрана — `var(--app-top,0px)` (Telegram во весь экран).

### React Native

`import { colors, radius, fontSize } from '@tracker/design-tokens'` → тема через `useColorScheme()`:
`colors.surface[scheme]`. Числа — уже в dp, `tracking` умножить на `fontSize` (`letterSpacing` в RN абсолютный).
Шрифты — те же Manrope и Unbounded (expo-font). Палитры пользователя — `primaryPalettes` / `secondaryPalettes`:
выбранный набор подменяет соответствующие ключи `colors` (как `--pl-*` / `--pd-*` в вебе).


## Скриншот-тесты

Снимки 7 экранов (сегодня, тренировка, программа, история, рекорды, питание, настройки) и 6 шторок
(добавить еду, ввод вручную, отдых, замена упражнения, завершение, выбор упражнения) в светлой и тёмной теме,
телефон 390 × 844. API подменено (`apps/web-e2e/visual/mock-api.ts`), дата зафиксирована — 3 декабря 2026, Ташкент.

| Что | Где |
|---|---|
| Тесты | `apps/web-e2e/visual/screens.spec.ts` (экраны), `sheets.spec.ts` (шторки) |
| Заглушки Supabase | `apps/web-e2e/visual/mock-api.ts` |
| Конфиг | `apps/web-e2e/playwright.visual.config.mts` (Chromium, без service worker) |
| Эталоны | `apps/web-e2e/visual/__screenshots__/*.png` — снимает **только CI** |
| CI | job `visual` в `.github/workflows/ci.yml`, образ `mcr.microsoft.com/playwright:v<версия>-noble` |

### Почему эталоны только из CI

Шрифты, сглаживание и рендер отличаются между macOS, Windows и Linux — локальный снимок «упадёт» в CI на пару пикселей.
CI-образ фиксирован, поэтому эталон из него воспроизводим. Допуск — 0,2 % пикселей.

### Поменял вид — обнови эталон

1. Запушь изменение в `main` — job `visual` покраснеет (это ожидаемо).
2. Запусти **Actions → Visual baselines → Run workflow** (`changed` — только отличающиеся и новые, `all` — все) или:

```bash
gh api -X POST repos/lexoice1997/workout-tracker/actions/workflows/visual-baselines.yml/dispatches -f ref=main -f inputs[mode]=changed
```

3. Workflow снимет PNG в docker-образе Playwright и закоммитит их в `main`. Забери: `git pull`.
   Коммит бота CI не запускает — следующий push проверит, или вручную: `gh api -X POST repos/lexoice1997/workout-tracker/actions/workflows/ci.yml/dispatches -f ref=main`.

Перед запуском посмотри diff в артефакте `visual-diff` упавшего job — убедись, что поменялось только то, что хотел.

### Доступность

`a11y.spec.ts` прогоняет axe-core (WCAG 2.1 A/AA) по тем же экранам и шторкам в обеих темах — в той же job `visual`.
Типичные ошибки и как чинить:

| Правило | Что значит | Как чинить |
|---|---|---|
| `color-contrast` | текст < 4.5:1 | текстовый токен вместо заливочного; новый цвет — через `palettes.ts` |
| `label-content-name-mismatch` | `aria-label` не содержит видимый текст | убрать `aria-label`, пояснение — `<span class="sr-only">` после видимого текста |
| `button-name` / `link-name` | у кнопки-иконки нет имени | `aria-label` |

Тест упал без намерения что-то менять — смотри артефакт `visual-diff` (HTML-отчёт с diff-картинками).

### Локально

```bash
pnpm exec nx build web
pnpm exec playwright test -c apps/web-e2e/playwright.visual.config.mts --update-snapshots
```

Снимки лягут в `__screenshots__` — посмотреть глазами и **удалить**, не коммитить. В песочнице с браузером другой ревизии
задай `PW_CHROMIUM=/путь/к/chromium`.
