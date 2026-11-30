// apps/web/src/app/telegram-chrome.ts — обвязка Telegram Mini App: цвета, разворот, системная «Назад»
import { Location } from '@angular/common';
import { inject } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { telegramWebApp } from '@web/shared/lib/telegram';
import { filter } from 'rxjs';

const BACKGROUND = '#f5f5f4'; // stone-100, как theme-color в index.html
/** Разделы из нижней навигации и вход: на них «Назад» закрывала бы приложение — кнопку прячем */
const ROOTS = new Set(['/today', '/history', '/progress', '/nutrition', '/more', '/login']);

/** provideAppInitializer: вне Telegram ничего не делает */
export function setupTelegramChrome(): void {
  const app = telegramWebApp();
  if (!app) return;
  const router = inject(Router);
  const location = inject(Location);

  app.ready();
  app.expand();
  if (app.isVersionAtLeast('7.7')) app.disableVerticalSwipes?.(); // свайп вниз по списку подходов не должен закрывать приложение
  app.setHeaderColor(BACKGROUND);
  app.setBackgroundColor(BACKGROUND);
  if (app.isVersionAtLeast('7.10')) app.setBottomBarColor?.(BACKGROUND);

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
