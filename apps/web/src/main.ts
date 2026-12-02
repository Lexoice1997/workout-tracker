import { bootstrapApplication } from '@angular/platform-browser';
import { loadLanguage } from '@web/shared/i18n';
import { loadTelegramSdk } from '@web/shared/lib/telegram';
import { applyColors } from '@web/shared/lib/palette';
import { applyTheme } from '@web/shared/lib/theme';
import { appConfig } from './app/app.config';
import { App } from './app/app';

applyTheme(); // ручная тема и цвет статус-бара — сразу
applyColors(); // свои основной и дополнительный цвета

// Словарь языка и (в Telegram) SDK — параллельно, потом Angular. SDK читает #tgWebAppData до роутера
Promise.all([loadLanguage(), loadTelegramSdk()])
  .then(() => bootstrapApplication(App, appConfig))
  .catch((err) => console.error(err));
