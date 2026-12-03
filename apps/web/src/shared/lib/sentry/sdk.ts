// apps/web/src/shared/lib/sentry/sdk.ts — то, что нужно от Sentry, и ничего больше.
// Зачем отдельный файл: `import('@sentry/angular')` тянет весь пакет (replay, feedback, профайлер…) — чанк ~450 kB.
// Динамический импорт этого модуля даёт сборщику выкинуть неиспользуемое.
export { captureException, init } from '@sentry/angular';
