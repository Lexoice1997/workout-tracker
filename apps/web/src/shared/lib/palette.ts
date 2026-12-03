// apps/web/src/shared/lib/palette.ts — свои цвета: основной (кнопки, выделение) и дополнительный (серия, разгрузка, предупреждения).
// Готовые наборы, а не произвольный цвет: у каждого проверены контраст текста и вариант для тёмной темы.
// Ставим как --pl-* (светлая) и --pd-* (тёмная) на <html>: styles.css сам берёт нужные по теме, в том числе «как в системе».
// Выбор хранится на устройстве, как и тема; скрипт в index.html ставит переменные до отрисовки.
import { signal } from '@angular/core';
import { type PaletteSet, primaryPalettes, type PrimaryTokens, secondaryPalettes, type SecondaryTokens } from '@tracker/design-tokens';
import type { TKey } from '@web/shared/i18n';

export interface Palette<T> {
  readonly id: string;
  /** Ключ словаря colors.* — переводить при показе */
  readonly label: TKey;
  readonly light: T;
  readonly dark: T;
}

// Сами наборы — в @tracker/design-tokens (общие с React Native, контраст проверен тестом)
const withLabel = <T>(sets: readonly PaletteSet<T>[]): readonly Palette<T>[] =>
  sets.map((p) => ({ ...p, label: `colors.${p.id}` as TKey }));

export const PRIMARY: readonly Palette<PrimaryTokens>[] = withLabel<PrimaryTokens>(primaryPalettes);
export const SECONDARY: readonly Palette<SecondaryTokens>[] = withLabel<SecondaryTokens>(secondaryPalettes);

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
