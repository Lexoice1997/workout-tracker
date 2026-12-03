import { bootstrapApplication } from '@angular/platform-browser';
import { loadLanguage } from '@web/shared/i18n';
import { loadTelegramSdk } from '@web/shared/lib/telegram';
import { applyColors } from '@web/shared/lib/palette';
import { applyTheme } from '@web/shared/lib/theme';
import { captureError, initSentry, loadSentry } from '@web/shared/lib/sentry';
import { appConfig } from './app/app.config';
import { App } from './app/app';

initSentry(); // первым: ловит и ошибки загрузки словаря/SDK (в буфер, сам SDK грузится позже)
applyTheme(); // ручная тема и цвет статус-бара — сразу
applyColors(); // свои основной и дополнительный цвета

// Словарь языка и (в Telegram) SDK — параллельно, потом Angular. SDK читает #tgWebAppData до роутера
Promise.all([loadLanguage(), loadTelegramSdk()])
  .then(() => bootstrapApplication(App, appConfig))
  .then(
    // SDK — когда браузер свободен: на медленной сети он не должен отнимать полосу у данных экрана и шрифтов
    () => whenIdle(() => void loadSentry()),
    (err: unknown) => {
      console.error(err);
      captureError(err); // приложение не стартовало — ErrorHandler Angular ещё не работает
      void loadSentry(); // и отправить сразу
    },
  );

/** После `load` и простоя (Safari без requestIdleCallback — через 3 с) */
function whenIdle(run: () => void): void {
  const idle = () => ('requestIdleCallback' in window ? requestIdleCallback(run, { timeout: 5000 }) : setTimeout(run, 3000));
  if (document.readyState === 'complete') idle();
  else window.addEventListener('load', idle, { once: true });
}
