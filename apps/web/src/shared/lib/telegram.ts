// apps/web/src/shared/lib/telegram.ts — Telegram Mini App: загрузка SDK и типизированный доступ к WebApp
// https://core.telegram.org/bots/webapps

interface Insets { readonly top: number; readonly bottom: number; readonly left: number; readonly right: number }

/** Только то, чем пользуемся. Полный API — в документации */
export interface TelegramWebApp {
  readonly initData: string;
  readonly initDataUnsafe: { readonly user?: { readonly id: number; readonly first_name?: string; readonly username?: string } };
  readonly version: string;
  readonly platform: string;
  readonly colorScheme: 'light' | 'dark';
  onEvent?(event: 'themeChanged' | 'safeAreaChanged' | 'contentSafeAreaChanged' | 'fullscreenChanged', cb: () => void): void;
  isVersionAtLeast(version: string): boolean;
  ready(): void;
  /** Открыть t.me-ссылку внутри Telegram (Mini App при этом сворачивается в чат) */
  openTelegramLink?(url: string): void;
  /** Открыть внешнюю ссылку во встроенном/системном браузере, не закрывая Mini App */
  openLink?(url: string): void;
  expand(): void;
  /** Bot API 8.0: на весь экран, шапки Telegram нет — его кнопки поверх контента */
  requestFullscreen?(): void;
  readonly isFullscreen?: boolean;
  /** Bot API 8.0: вырез и статус-бар устройства */
  readonly safeAreaInset?: Insets;
  /** Bot API 8.0: кнопки Telegram («Закрыть», «⋯») поверх контента в полноэкранном режиме */
  readonly contentSafeAreaInset?: Insets;
  disableVerticalSwipes?(): void;
  setHeaderColor(color: string): void;
  setBackgroundColor(color: string): void;
  setBottomBarColor?(color: string): void;
  readonly BackButton: {
    show(): void;
    hide(): void;
    onClick(cb: () => void): void;
    offClick(cb: () => void): void;
  };
  readonly HapticFeedback: {
    selectionChanged(): void;
    impactOccurred(style: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft'): void;
    notificationOccurred(type: 'error' | 'success' | 'warning'): void;
  };
}

declare global {
  interface Window {
    Telegram?: { WebApp?: TelegramWebApp };
  }
}

const SDK = 'https://telegram.org/js/telegram-web-app.js';
const FLAG = 'tg-mini-app'; // sessionStorage: перезагрузка внутри Telegram может прийти уже без #tgWebAppData

/** Открыто ли приложение внутри Telegram: клиент кладёт параметры запуска в hash URL */
function launchedFromTelegram(): boolean {
  try {
    if (location.hash.includes('tgWebAppData')) {
      sessionStorage.setItem(FLAG, '1');
      return true;
    }
    return sessionStorage.getItem(FLAG) === '1';
  } catch {
    return location.hash.includes('tgWebAppData');
  }
}

/**
 * Вызывается в main.ts до старта Angular: SDK читает hash раньше, чем роутер его затрёт.
 * Обычным браузерам скрипт не грузим — лишний запрос на чужой домен.
 */
export function loadTelegramSdk(): Promise<void> {
  if (!launchedFromTelegram()) return Promise.resolve();
  return new Promise((resolve) => {
    const script = document.createElement('script');
    script.src = SDK;
    script.onload = () => resolve();
    script.onerror = () => resolve(); // без SDK приложение работает как обычный сайт
    document.head.appendChild(script);
  });
}

/** WebApp, если мы внутри Telegram и он передал подписанные данные; иначе null */
export function telegramWebApp(): TelegramWebApp | null {
  const app = typeof window === 'undefined' ? undefined : window.Telegram?.WebApp;
  return app?.initData ? app : null;
}

/** Лёгкая вибрация на шаге ± — только в Telegram */
export function hapticSelection(): void {
  telegramWebApp()?.HapticFeedback.selectionChanged();
}

/** Отдых кончился — длинная вибрация, чтобы почувствовать телефон в кармане */
export function hapticNotification(): void {
  const app = telegramWebApp();
  if (app) app.HapticFeedback.notificationOccurred('warning');
  else navigator.vibrate?.([200, 100, 200]);
}

/** Подход записан — заметная вибрация; в браузере — navigator.vibrate, где есть */
export function hapticSuccess(): void {
  const app = telegramWebApp();
  if (app) app.HapticFeedback.notificationOccurred('success');
  else navigator.vibrate?.(30);
}

/** Открыть t.me-ссылку: в Mini App — средствами Telegram, в браузере — новой вкладкой (приложение Telegram перехватит) */
export function openTelegramLink(url: string): void {
  const app = telegramWebApp();
  if (app?.openTelegramLink) app.openTelegramLink(url);
  else window.open(url, '_blank', 'noopener');
}

/** Внешняя ссылка (YouTube и т.п.): в Mini App — openLink (иначе WebView Telegram может открыть её поверх приложения), в браузере — новая вкладка */
export function openExternalLink(url: string): void {
  const app = telegramWebApp();
  if (app?.openLink) app.openLink(url);
  else window.open(url, '_blank', 'noopener');
}
