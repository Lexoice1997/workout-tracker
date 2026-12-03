// apps/web/src/shared/lib/sentry.ts — отчёты об ошибках в Sentry (только прод-сборка).
// Зачем: ошибки из Telegram WebView и PWA на чужих телефонах иначе не увидеть.
// SDK (~120 kB) грузится отдельным чанком после старта приложения, а не в стартовом бандле.
// Ошибки, случившиеся до загрузки, копятся в буфере и уходят, как только SDK готов.
import { ErrorHandler, Injectable, isDevMode } from '@angular/core';
import type * as SentryModule from '@sentry/angular';
import { environment } from '@web/shared/config';

type SentrySdk = typeof SentryModule;

// В hash Telegram кладёт initData (имя, id, подпись) — в Sentry это уходить не должно
const scrubUrl = (url: string): string => url.replace(/#.*$/, '');

const MAX_EARLY = 20; // буфер на случай шторма ошибок до загрузки SDK
const early: unknown[] = [];
let sdk: SentrySdk | null = null;
let loading: Promise<void> | null = null;

const onError = (e: ErrorEvent) => buffer(e.error ?? e.message);
const onRejection = (e: PromiseRejectionEvent) => buffer(e.reason);

function buffer(error: unknown): void {
  if (early.length < MAX_EARLY) early.push(error);
}

/** Отправить ошибку: сразу, если SDK загружен, иначе — после загрузки */
export function captureError(error: unknown): void {
  if (sdk) sdk.captureException(error);
  else buffer(error);
}

/** main.ts, первым делом: ловим ошибки с самого старта, сам SDK — позже (loadSentry) */
export function initSentry(): void {
  if (isDevMode()) return; // в dev ошибки видно в консоли, квоту не тратим
  window.addEventListener('error', onError);
  window.addEventListener('unhandledrejection', onRejection);
}

/** Загрузить SDK, когда приложение уже показано (или не стартовало — тогда сразу) */
export function loadSentry(): Promise<void> {
  if (isDevMode()) return Promise.resolve();
  loading ??= import('@sentry/angular')
    .then((s) => {
      s.init({
        dsn: environment.sentryDsn,
        beforeSend(event) {
          if (event.request?.url) event.request.url = scrubUrl(event.request.url);
          return event;
        },
        beforeBreadcrumb(crumb) {
          // навигация и запросы тоже несут URL с hash
          const data = crumb.data;
          if (data) {
            for (const key of ['from', 'to', 'url'] as const) {
              const value: unknown = data[key];
              if (typeof value === 'string') data[key] = scrubUrl(value);
            }
          }
          return crumb;
        },
      });
      // дальше глобальные ошибки ловит сам SDK — свои слушатели снимаем, чтобы не задваивать
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onRejection);
      sdk = s;
      for (const e of early.splice(0)) s.captureException(e);
    })
    .catch(() => undefined); // чанк не загрузился (нет сети) — без отчётов, приложение работает
  return loading;
}

/** ErrorHandler Angular: в консоль, как стандартный, и в Sentry */
@Injectable()
export class SentryErrorHandler implements ErrorHandler {
  handleError(error: unknown): void {
    console.error(error);
    captureError(error);
  }
}
