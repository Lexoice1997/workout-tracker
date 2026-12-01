import { bootstrapApplication } from '@angular/platform-browser';
import { loadTelegramSdk } from '@web/shared/lib/telegram';
import { applyTheme } from '@web/shared/lib/theme';
import { appConfig } from './app/app.config';
import { App } from './app/app';

applyTheme(); // ручная тема и цвет статус-бара — сразу

// В Telegram сначала SDK (он читает #tgWebAppData), потом Angular; в браузере — сразу Angular
loadTelegramSdk()
  .then(() => bootstrapApplication(App, appConfig))
  .catch((err) => console.error(err));
