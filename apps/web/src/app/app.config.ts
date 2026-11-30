// apps/web/src/app/app.config.ts — Angular 22 (zoneless по умолчанию)
import { type ApplicationConfig, isDevMode, provideAppInitializer, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { provideServiceWorker } from '@angular/service-worker';
import { provideSupabase } from '@web/shared/api';
import { appRoutes } from './app.routes';
import { setupTelegramChrome } from './telegram-chrome';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(appRoutes, withComponentInputBinding()),
    provideSupabase(),
    provideAppInitializer(setupTelegramChrome), // в Telegram Mini App: цвета, разворот, «Назад»
    // Кэш оболочки: приложение открывается без сети. В dev выключен, чтобы не мешал hot reload.
    provideServiceWorker('ngsw-worker.js', {
      enabled: !isDevMode(),
      registrationStrategy: 'registerWhenStable:30000',
    }),
  ],
};
