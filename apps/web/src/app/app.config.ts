// apps/web/src/app/app.config.ts — Angular 22 (zoneless по умолчанию)
import { type ApplicationConfig, ErrorHandler, inject, isDevMode, provideAppInitializer, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, TitleStrategy, withComponentInputBinding } from '@angular/router';
import { provideServiceWorker } from '@angular/service-worker';
import { ExerciseRepository, SupabaseExerciseRepository } from '@web/entities/exercise';
import { MealSync } from '@web/entities/meal';
import { WaterSync } from '@web/entities/water';
import { provideSupabase } from '@web/shared/api';
import { sentryErrorHandler } from '@web/shared/lib/sentry';
import { appRoutes } from './app.routes';
import { setupScrollRestoration } from './scroll-restoration';
import { setupTelegramChrome } from './telegram-chrome';
import { I18nTitleStrategy } from './title.strategy';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    { provide: ErrorHandler, useFactory: sentryErrorHandler }, // необработанные ошибки → Sentry (+ консоль)
    provideRouter(appRoutes, withComponentInputBinding()),
    { provide: TitleStrategy, useClass: I18nTitleStrategy },
    provideSupabase(),
    // root, а не в странице: миниатюры упражнений (ExerciseMediaStore) нужны во многих списках
    { provide: ExerciseRepository, useExisting: SupabaseExerciseRepository },
    provideAppInitializer(setupScrollRestoration), // «назад» — туда же, где был, даже если данные экрана грузятся
    provideAppInitializer(setupTelegramChrome), // в Telegram Mini App: цвета, разворот, «Назад»
    // досылка офлайн-очереди еды и воды — с первого экрана, а не когда откроют «Питание»
    provideAppInitializer(() => void [inject(MealSync), inject(WaterSync)]),
    // Кэш оболочки: приложение открывается без сети. В dev выключен, чтобы не мешал hot reload.
    provideServiceWorker('ngsw-worker.js', {
      enabled: !isDevMode(),
      registrationStrategy: 'registerWhenStable:30000',
    }),
  ],
};
