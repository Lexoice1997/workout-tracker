// apps/web/src/app/telegram-chrome.ts — обвязка Telegram Mini App: тема, разворот, системная «Назад»
import { Location } from '@angular/common';
import { inject } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { telegramWebApp, type TelegramWebApp } from '@web/shared/lib/telegram';
import { filter } from 'rxjs';

/** Цвет фона темы (--bg в styles.css): шапка и низ Telegram сливаются с приложением */
const BG = { light: '#f5f6fa', dark: '#0e0f10' } as const;
/** Разделы нижней навигации, вход и знакомство: на них «Назад» закрывала бы приложение — кнопку прячем */
const ROOTS = new Set(['/today', '/nutrition', '/progress', '/history', '/login', '/welcome']);

/** Тема — из colorScheme Telegram: светлая или тёмная палитра приложения */
function applyTheme(app: TelegramWebApp): void {
  const scheme = app.colorScheme === 'dark' ? 'dark' : 'light';
  document.documentElement.dataset['theme'] = scheme;
  document.querySelector('meta[name="theme-color"]:not([media])')?.setAttribute('content', BG[scheme]);
  app.setHeaderColor(BG[scheme]);
  app.setBackgroundColor(BG[scheme]);
  if (app.isVersionAtLeast('7.10')) app.setBottomBarColor?.(BG[scheme]);
}

/** provideAppInitializer: вне Telegram ничего не делает */
export function setupTelegramChrome(): void {
  const app = telegramWebApp();
  if (!app) return;
  const router = inject(Router);
  const location = inject(Location);

  app.ready();
  app.expand();
  if (app.isVersionAtLeast('7.7')) app.disableVerticalSwipes?.(); // свайп вниз по списку подходов не должен закрывать приложение
  applyTheme(app);
  app.onEvent?.('themeChanged', () => applyTheme(app));

  let navigations = 0;
  app.BackButton.onClick(() => {
    // открыли сразу глубокую страницу — истории нет, идём на главную, а не из приложения
    if (navigations > 1) location.back();
    else void router.navigateByUrl('/today');
  });
  router.events.pipe(filter((e) => e instanceof NavigationEnd)).subscribe((e) => {
    navigations++;
    const path = e.urlAfterRedirects.split(/[?#]/)[0] ?? '/';
    if (ROOTS.has(path)) app.BackButton.hide();
    else app.BackButton.show();
  });
}
