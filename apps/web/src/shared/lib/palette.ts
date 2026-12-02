// apps/web/src/shared/lib/palette.ts — свои цвета: основной (кнопки, выделение) и дополнительный (серия, разгрузка, предупреждения).
// Готовые наборы, а не произвольный цвет: у каждого проверены контраст текста и вариант для тёмной темы.
// Ставим как --pl-* (светлая) и --pd-* (тёмная) на <html>: styles.css сам берёт нужные по теме, в том числе «как в системе».
// Выбор хранится на устройстве, как и тема; скрипт в index.html ставит переменные до отрисовки.
import { signal } from '@angular/core';
import type { TKey } from '@web/shared/i18n';

/** Что меняет основной цвет — токены из styles.css */
interface PrimaryTokens {
  readonly accent: string;
  readonly onAccent: string;
  readonly onAccentMuted: string;
  readonly accentText: string;
  readonly soft: string;
}
interface SecondaryTokens {
  readonly warm: string;
  readonly warmSoft: string;
}

export interface Palette<T> {
  readonly id: string;
  /** Ключ словаря colors.* — переводить при показе */
  readonly label: TKey;
  readonly light: T;
  readonly dark: T;
}

const DARK_INK = '#0e0f10';

export const PRIMARY: readonly Palette<PrimaryTokens>[] = [
  {
    id: 'standard', label: 'colors.standard',
    light: { accent: '#5b4bff', onAccent: '#ffffff', onAccentMuted: '#e4e1ff', accentText: '#4b3bef', soft: '#eceaff' },
    dark: { accent: '#c6f432', onAccent: DARK_INK, onAccentMuted: '#3a4a0a', accentText: '#c6f432', soft: '#262f0c' },
  },
  {
    id: 'violet', label: 'colors.violet',
    light: { accent: '#5b4bff', onAccent: '#ffffff', onAccentMuted: '#e4e1ff', accentText: '#4b3bef', soft: '#eceaff' },
    dark: { accent: '#a99bff', onAccent: DARK_INK, onAccentMuted: '#3d3470', accentText: '#b9adff', soft: '#221d3f' },
  },
  {
    id: 'blue', label: 'colors.blue',
    light: { accent: '#2563eb', onAccent: '#ffffff', onAccentMuted: '#dbe6ff', accentText: '#1d4ed8', soft: '#e3ecff' },
    dark: { accent: '#60a5fa', onAccent: DARK_INK, onAccentMuted: '#1e3a5f', accentText: '#7cb6ff', soft: '#15253d' },
  },
  {
    id: 'teal', label: 'colors.teal',
    light: { accent: '#0f766e', onAccent: '#ffffff', onAccentMuted: '#c8efe9', accentText: '#0f766e', soft: '#d9f5f0' },
    dark: { accent: '#2dd4bf', onAccent: DARK_INK, onAccentMuted: '#134e48', accentText: '#5eead4', soft: '#0f2e2b' },
  },
  {
    id: 'green', label: 'colors.green',
    light: { accent: '#15803d', onAccent: '#ffffff', onAccentMuted: '#cdf3da', accentText: '#166534', soft: '#dcfce7' },
    dark: { accent: '#4ade80', onAccent: DARK_INK, onAccentMuted: '#14532d', accentText: '#4ade80', soft: '#10291a' },
  },
  {
    id: 'lime', label: 'colors.lime',
    light: { accent: '#84cc16', onAccent: '#17171c', onAccentMuted: '#3b5a07', accentText: '#4d7c0f', soft: '#ecfccb' },
    dark: { accent: '#c6f432', onAccent: DARK_INK, onAccentMuted: '#3a4a0a', accentText: '#c6f432', soft: '#262f0c' },
  },
  {
    id: 'orange', label: 'colors.orange',
    light: { accent: '#c2410c', onAccent: '#ffffff', onAccentMuted: '#ffe4cc', accentText: '#c2410c', soft: '#ffedd5' },
    dark: { accent: '#fb923c', onAccent: DARK_INK, onAccentMuted: '#5a2e10', accentText: '#fdba74', soft: '#3a2214' },
  },
  {
    id: 'pink', label: 'colors.pink',
    light: { accent: '#be185d', onAccent: '#ffffff', onAccentMuted: '#fbd5e8', accentText: '#be185d', soft: '#fce7f3' },
    dark: { accent: '#f472b6', onAccent: DARK_INK, onAccentMuted: '#5c1f3f', accentText: '#f9a8d4', soft: '#3a1428' },
  },
];

export const SECONDARY: readonly Palette<SecondaryTokens>[] = [
  { id: 'orange', label: 'colors.orange', light: { warm: '#d9541e', warmSoft: '#ffe9de' }, dark: { warm: '#ff8a50', warmSoft: '#3a2216' } },
  { id: 'amber', label: 'colors.amber', light: { warm: '#a16207', warmSoft: '#fef3c7' }, dark: { warm: '#fbbf24', warmSoft: '#3a2c0c' } },
  { id: 'red', label: 'colors.red', light: { warm: '#dc2626', warmSoft: '#fee2e2' }, dark: { warm: '#f87171', warmSoft: '#3b1717' } },
  { id: 'pink', label: 'colors.pink', light: { warm: '#be185d', warmSoft: '#fce7f3' }, dark: { warm: '#f472b6', warmSoft: '#3a1428' } },
  { id: 'violet', label: 'colors.violet', light: { warm: '#7c3aed', warmSoft: '#ede9fe' }, dark: { warm: '#a78bfa', warmSoft: '#221a3d' } },
  { id: 'blue', label: 'colors.blue', light: { warm: '#2563eb', warmSoft: '#dbeafe' }, dark: { warm: '#60a5fa', warmSoft: '#15253d' } },
  { id: 'green', label: 'colors.green', light: { warm: '#15803d', warmSoft: '#dcfce7' }, dark: { warm: '#4ade80', warmSoft: '#10291a' } },
];

export interface ColorPrefs {
  readonly primary: string;
  readonly secondary: string;
}

const KEY = 'colors';        // выбор: { primary, secondary }
const VARS_KEY = 'color-vars'; // готовые CSS-переменные — их ставит скрипт в index.html до старта
const DEFAULT: ColorPrefs = { primary: 'standard', secondary: 'orange' };

function read(): ColorPrefs {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<ColorPrefs> | null;
    return {
      primary: PRIMARY.some((p) => p.id === v?.primary) ? v!.primary! : DEFAULT.primary,
      secondary: SECONDARY.some((p) => p.id === v?.secondary) ? v!.secondary! : DEFAULT.secondary,
    };
  } catch {
    return DEFAULT;
  }
}

export const colorPrefs = signal<ColorPrefs>(read());

const kebab = (s: string) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

/** { '--pl-accent': '#…', '--pd-accent': '#…', … } для выбранных наборов; стандартные — пусто, решает styles.css */
function cssVars(prefs: ColorPrefs): Record<string, string> {
  const vars: Record<string, string> = {};
  const add = (tokens: object, prefix: string) => {
    for (const [k, v] of Object.entries(tokens)) vars[`--${prefix}-${kebab(k)}`] = v as string;
  };
  const primary = PRIMARY.find((p) => p.id === prefs.primary);
  if (primary && primary.id !== DEFAULT.primary) {
    add(primary.light, 'pl');
    add(primary.dark, 'pd');
  }
  const secondary = SECONDARY.find((p) => p.id === prefs.secondary);
  if (secondary && secondary.id !== DEFAULT.secondary) {
    add(secondary.light, 'pl');
    add(secondary.dark, 'pd');
  }
  return vars;
}

let applied: readonly string[] = [];

/** Поставить переменные на <html>. При старте и после выбора */
export function applyColors(prefs = colorPrefs()): void {
  const style = document.documentElement.style;
  applied.forEach((name) => style.removeProperty(name));
  const vars = cssVars(prefs);
  for (const [name, value] of Object.entries(vars)) style.setProperty(name, value);
  applied = Object.keys(vars);
}

export function setColors(patch: Partial<ColorPrefs>): void {
  const prefs = { ...colorPrefs(), ...patch };
  colorPrefs.set(prefs);
  applyColors(prefs);
  try {
    const vars = cssVars(prefs);
    if (Object.keys(vars).length) {
      localStorage.setItem(KEY, JSON.stringify(prefs));
      localStorage.setItem(VARS_KEY, JSON.stringify(vars));
    } else {
      localStorage.removeItem(KEY);
      localStorage.removeItem(VARS_KEY);
    }
  } catch {
    /* не сохранилось — цвета всё равно сменятся до перезапуска */
  }
}
