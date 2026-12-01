// apps/web/src/shared/lib/theme.ts — тема: как в системе / светлая / тёмная. Выбор хранится на устройстве.
// Палитры — в styles.css: html[data-theme] выбирает тёмную или светлую, без атрибута решает prefers-color-scheme.
import { signal } from '@angular/core';

export type ThemePref = 'system' | 'light' | 'dark';
export type Scheme = 'light' | 'dark';

/** Ключ localStorage; его же читает скрипт в index.html, чтобы не мигала чужая тема до старта */
const KEY = 'theme';

/** Цвет фона темы (--bg в styles.css): статус-бар браузера, шапка и низ Telegram */
export const THEME_BG: Readonly<Record<Scheme, string>> = { light: '#f5f6fa', dark: '#0e0f10' };

function read(): ThemePref {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'light' || v === 'dark' ? v : 'system';
  } catch {
    return 'system'; // приватный режим или запрет хранилища
  }
}

/** Выбор человека; 'system' — следовать системе (в Telegram — теме Telegram) */
export const themePref = signal<ThemePref>(read());

/** «Системная» тема: null — решает CSS по prefers-color-scheme; в Telegram подменяется его colorScheme */
let systemScheme: () => Scheme | null = () => null;
const listeners = new Set<(scheme: Scheme) => void>();

/** Telegram: «как в системе» значит «как в Telegram» */
export function setSystemScheme(source: () => Scheme | null): void {
  systemScheme = source;
  applyTheme();
}

/** Подписка на итоговую тему — красить то, что вне CSS (шапка Telegram) */
export function onSchemeChange(fn: (scheme: Scheme) => void): void {
  listeners.add(fn);
}

export function setThemePref(pref: ThemePref): void {
  themePref.set(pref);
  try {
    if (pref === 'system') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, pref);
  } catch {
    /* не сохранилось — тема всё равно сменится до перезапуска */
  }
  applyTheme();
}

/** html[data-theme] и цвет статус-бара по выбору. Вызывается при старте и при смене темы Telegram */
export function applyTheme(): void {
  const pref = themePref();
  const scheme = pref === 'system' ? systemScheme() : pref;
  const root = document.documentElement;
  if (scheme) root.dataset['theme'] = scheme;
  else delete root.dataset['theme'];

  const effective: Scheme = scheme ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  // метатеги с media браузер выбирает по системе: при ручной теме ставим цвет выбора во все
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => {
    const media = m.getAttribute('media') ?? '';
    const own: Scheme | null = media.includes('dark') ? 'dark' : media.includes('light') ? 'light' : null;
    m.setAttribute('content', THEME_BG[scheme ?? own ?? effective]);
  });
  listeners.forEach((fn) => fn(effective));
}
