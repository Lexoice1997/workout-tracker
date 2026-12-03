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

1. Удали PNG экрана, который осознанно изменился (или всю папку `__screenshots__`).
2. Запушь. Job `visual` снимет недостающие эталоны и приложит артефакт `visual-baselines` (в логе — warning).
3. Скачай и закоммить:

```bash
RUN=$(gh api "repos/lexoice1997/workout-tracker/actions/runs?head_sha=$(git rev-parse HEAD)" --jq '.workflow_runs[0].id')
ART=$(gh api "repos/lexoice1997/workout-tracker/actions/runs/$RUN/artifacts" --jq '.artifacts[] | select(.name=="visual-baselines") | .id')
gh api "repos/lexoice1997/workout-tracker/actions/artifacts/$ART/zip" > /tmp/baselines.zip
unzip -o /tmp/baselines.zip -d apps/web-e2e/visual/__screenshots__
```

Тест упал без намерения что-то менять — смотри артефакт `visual-diff` (HTML-отчёт с diff-картинками).

### Локально

```bash
pnpm exec nx build web
pnpm exec playwright test -c apps/web-e2e/playwright.visual.config.mts --update-snapshots
```

Снимки лягут в `__screenshots__` — посмотреть глазами и **удалить**, не коммитить. В песочнице с браузером другой ревизии
задай `PW_CHROMIUM=/путь/к/chromium`.
