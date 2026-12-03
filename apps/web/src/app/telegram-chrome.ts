// apps/web/src/app/telegram-chrome.ts — обвязка Telegram Mini App: тема, разворот, системная «Назад»
import { Location } from '@angular/common';
import { inject } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { canGoBack } from '@web/shared/lib/nav-history';
import { telegramWebApp, type TelegramWebApp } from '@web/shared/lib/telegram';
import { applyTheme, onSchemeChange, setSystemScheme, THEME_BG, type Scheme } from '@web/shared/lib/theme';
import { filter } from 'rxjs';

/** Разделы нижней навигации, вход и знакомство: на них «Назад» закрывала бы приложение — кнопку прячем */
const ROOTS = new Set(['/today', '/nutrition', '/profile', '/login', '/welcome']);

/** Шапка и низ Telegram — цветом фона темы, чтобы сливались с приложением */
function paintChrome(app: TelegramWebApp, scheme: Scheme): void {
  app.setHeaderColor(THEME_BG[scheme]);
  app.setBackgroundColor(THEME_BG[scheme]);
  if (app.isVersionAtLeast('7.10')) app.setBottomBarColor?.(THEME_BG[scheme]);
}

/** Телефон: на весь экран, как нативное приложение. Десктоп Telegram — нет: развернулось бы на весь монитор */
const MOBILE = new Set(['ios', 'android', 'android_x']);

function goFullscreen(app: TelegramWebApp): void {
  // --app-top: сколько сверху занято статус-баром и кнопками Telegram; без полноэкранного режима — 0
  const paintInsets = (): void => {
    // не в полноэкранном — шапка Telegram сама держит место, свой отступ не нужен
    const top = app.isFullscreen ? (app.safeAreaInset?.top ?? 0) + (app.contentSafeAreaInset?.top ?? 0) : 0;
    document.documentElement.style.setProperty('--app-top', `${top}px`);
  };
  app.onEvent?.('safeAreaChanged', paintInsets);
  app.onEvent?.('contentSafeAreaChanged', paintInsets);
  app.onEvent?.('fullscreenChanged', paintInsets);
  paintInsets();
  // старый клиент (до 8.0) метода не знает — остаёмся в expand()
  if (MOBILE.has(app.platform) && app.isVersionAtLeast('8.0') && !app.isFullscreen) app.requestFullscreen?.();
}

/** provideAppInitializer: вне Telegram ничего не делает */
export function setupTelegramChrome(): void {
  const app = telegramWebApp();
  if (!app) return;
  const router = inject(Router);
  const location = inject(Location);

  app.ready();
  app.expand();
  goFullscreen(app);
  if (app.isVersionAtLeast('7.7')) app.disableVerticalSwipes?.(); // свайп вниз по списку подходов не должен закрывать приложение
  // тема: выбор в настройках, а «как в системе» — как в Telegram
  onSchemeChange((scheme) => paintChrome(app, scheme));
  setSystemScheme(() => (app.colorScheme === 'dark' ? 'dark' : 'light'));
  app.onEvent?.('themeChanged', applyTheme);

  app.BackButton.onClick(() => {
    // открыли сразу глубокую страницу — истории нет, идём на главную, а не из приложения
    if (canGoBack(location)) location.back();
    else void router.navigateByUrl('/today');
  });
  router.events.pipe(filter((e) => e instanceof NavigationEnd)).subscribe((e) => {
    const path = e.urlAfterRedirects.split(/[?#]/)[0] ?? '/';
    if (ROOTS.has(path)) app.BackButton.hide();
    else app.BackButton.show();
  });
}
