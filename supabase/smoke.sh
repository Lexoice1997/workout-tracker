#!/usr/bin/env bash
# supabase/smoke.sh — смоук Edge Functions на проде: каждая функция стартует и отвечает.
# Зачем: рантайм Supabase ≠ Deno из CI. Пакет, который проходит deno check и тесты, может падать при загрузке
# (так было с @sentry/deno: 500 у всех функций после установки секрета SENTRY_DSN).
# Шлём запрос без авторизации: живая функция отвечает 4xx (нет входа / нет секрета / не тот метод),
# упавшая при старте — 5xx (WORKER_ERROR) или не отвечает. Данные не трогаем, ИИ не зовём.
# Запуск: SUPABASE_URL=https://<ref>.supabase.co bash supabase/smoke.sh
set -uo pipefail

BASE="${SUPABASE_URL:?нужен SUPABASE_URL}/functions/v1"

# функция | путь после /functions/v1/ | тело
PROBES=(
  "delete-account|delete-account|{}"
  "estimate-meal|estimate-meal|{}"
  "tg-auth|tg-auth|{\"action\":\"smoke\"}"
  "weekly-report|weekly-report|{}"
  "meal-mcp|meal-mcp/smoke-not-a-secret|{}"
  "reminders|reminders|{}"
  "telegram-bot|telegram-bot|{}"
)

# все папки функций должны быть в списке: новая функция без смоука — ошибка
missing=$(comm -23 <(ls -d supabase/functions/*/ | xargs -n1 basename | grep -v '^_' | sort) \
                   <(printf '%s\n' "${PROBES[@]}" | cut -d'|' -f1 | sort))
if [ -n "$missing" ]; then
  echo "::error::Нет смоука для функций: $missing — добавь строку в PROBES (supabase/smoke.sh)"
  exit 1
fi

failed=0
for probe in "${PROBES[@]}"; do
  IFS='|' read -r name path body <<<"$probe"
  status=000
  for attempt in 1 2 3; do # холодный старт или сетевой сбой — не повод будить человека
    status=$(curl -s -o /tmp/smoke-body -w '%{http_code}' --max-time 20 -X POST "$BASE/$path" \
      -H 'Content-Type: application/json' -d "$body") || status=000
    [[ "$status" =~ ^4 ]] && break
    sleep $((attempt * 3))
  done
  if [[ "$status" =~ ^4 ]]; then
    echo "✓ $name: $status"
  else
    echo "::error::$name: HTTP $status — $(head -c 200 /tmp/smoke-body 2>/dev/null)"
    failed=1
  fi
done
exit $failed
