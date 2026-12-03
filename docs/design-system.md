# Дизайн-система Workout Tracker

Один вид для веба (Angular) и будущего мобильного приложения (React Native).
Раздел про токены появится следующим шагом; здесь пока — как защищён текущий вид.

## Скриншот-тесты

Снимки 7 экранов (сегодня, тренировка, программа, история, рекорды, питание, настройки) в светлой и тёмной теме,
телефон 390 × 844. API подменено (`apps/web-e2e/visual/mock-api.ts`), дата зафиксирована — 3 декабря 2026, Ташкент.

| Что | Где |
|---|---|
| Тесты | `apps/web-e2e/visual/screens.spec.ts` |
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

Перед запуском посмотри diff в артефакте `visual-diff` упавшего job — убедись, что поменялось только то, что хотел.

Тест упал без намерения что-то менять — смотри артефакт `visual-diff` (HTML-отчёт с diff-картинками).

### Локально

```bash
pnpm exec nx build web
pnpm exec playwright test -c apps/web-e2e/playwright.visual.config.mts --update-snapshots
```

Снимки лягут в `__screenshots__` — посмотреть глазами и **удалить**, не коммитить. В песочнице с браузером другой ревизии
задай `PW_CHROMIUM=/путь/к/chromium`.
