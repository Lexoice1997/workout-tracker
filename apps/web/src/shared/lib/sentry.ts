// apps/web/src/shared/lib/sentry.ts — отчёты об ошибках в Sentry (только прод-сборка).
// Зачем: ошибки из Telegram WebView и PWA на чужих телефонах иначе не увидеть.
import { isDevMode } from '@angular/core';
import * as Sentry from '@sentry/angular';
import { environment } from '@web/shared/config';

// В hash Telegram кладёт initData (имя, id, подпись) — в Sentry это уходить не должно
const scrubUrl = (url: string): string => url.replace(/#.*$/, '');

export function initSentry(): void {
  Sentry.init({
    dsn: environment.sentryDsn,
    enabled: !isDevMode(), // в dev ошибки видно в консоли, квоту не тратим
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
}

/** ErrorHandler Angular → Sentry. Подставляется в providers корня. */
export const sentryErrorHandler = (): Sentry.SentryErrorHandler => Sentry.createErrorHandler();
