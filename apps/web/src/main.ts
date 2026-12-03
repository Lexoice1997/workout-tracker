import { bootstrapApplication } from '@angular/platform-browser';
import * as Sentry from '@sentry/angular';
import { loadLanguage } from '@web/shared/i18n';
import { loadTelegramSdk } from '@web/shared/lib/telegram';
import { applyColors } from '@web/shared/lib/palette';
import { applyTheme } from '@web/shared/lib/theme';
import { initSentry } from '@web/shared/lib/sentry';
import { appConfig } from './app/app.config';
import { App } from './app/app';

initSentry(); // первым: ловит и ошибки загрузки словаря/SDK
applyTheme(); // ручная тема и цвет статус-бара — сразу
applyColors(); // свои основной и дополнительный цвета

// Словарь языка и (в Telegram) SDK — параллельно, потом Angular. SDK читает #tgWebAppData до роутера
Promise.all([loadLanguage(), loadTelegramSdk()])
  .then(() => bootstrapApplication(App, appConfig))
  .catch((err: unknown) => {
    console.error(err);
    Sentry.captureException(err); // приложение не стартовало — ErrorHandler Angular ещё не работает
  });
