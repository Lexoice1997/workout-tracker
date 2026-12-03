#!/usr/bin/env bash
# apps/web/scripts/deploy-build.sh — прод-сборка для Cloudflare Workers Builds + source maps в Sentry.
# Запуск: pnpm exec nx run web:deploy-build (команда сборки в Cloudflare).
# Карты уходят в Sentry и удаляются из dist: публично их не раздаём.
# Без SENTRY_AUTH_TOKEN — обычная сборка, загрузка пропускается.
set -euo pipefail

OUT=dist/apps/web/browser

# deploy = production + карты скриптов (Nx не склеивает конфигурации через запятую)
pnpm exec nx run web:build:deploy

# Сборщик Angular сам пишет `//# debugId=` (id есть и в .map), но без рантайм-сниппета SDK его не видит,
# а sentry-cli при готовом комментарии сниппет не добавляет. Убираем комментарий — inject возьмёт id из .map.
find "$OUT" -name '*.js' -exec sed -i '/^\/\/# debugId=/d' {} +

# debug-id + рантайм-сниппет в каждый .js: Sentry сопоставит ошибку с картой без release и путей.
# Воркеры Angular (ngsw, safety) — не наш код, не трогаем
pnpm exec sentry-cli sourcemaps inject "$OUT" --ignore "ngsw-worker.js" --ignore "safety-worker.js" --ignore "worker-basic.min.js"

if [ -n "${SENTRY_AUTH_TOKEN:-}" ]; then
  # не валим деплой из-за Sentry: без карт стектрейсы хуже, но приложение важнее
  pnpm exec sentry-cli sourcemaps upload --project "${SENTRY_PROJECT:-workout-tracker}" "$OUT" \
    || echo '⚠️ sentry: карты не загружены, деплой продолжается'
else
  echo 'sentry: SENTRY_AUTH_TOKEN не задан — карты не загружаются'
fi

# карты — только в Sentry: удаляем файлы и ссылки на них (иначе DevTools ловит 404)
find "$OUT" -name '*.map' -delete
find "$OUT" -name '*.js' -exec sed -i '/^\/\/# sourceMappingURL=/d' {} +

# inject поменял .js → хэши в ngsw.json устарели; без пересчёта service worker отвергнет новую версию
pnpm exec ngsw-config "$OUT" apps/web/ngsw-config.json /
