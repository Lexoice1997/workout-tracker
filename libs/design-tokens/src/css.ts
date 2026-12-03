// libs/design-tokens/src/css.ts — токены → CSS для веба: переменные тем (:root, тёмная) и @theme для Tailwind 4.
// Результат лежит в generated/tokens.css (в git); spec сверяет его с этой функцией.
import { colors, customizableColors, fontFamily, fontSize, radius, tracking, type ColorToken } from './tokens.ts';

const kebab = (s: string) => s.replace(/[A-Z0-9]/g, (c) => `-${c.toLowerCase()}`).replace(/^-/, '');
const custom = new Set<ColorToken>(customizableColors);
const keys = Object.keys(colors) as ColorToken[];

/** Значение цвета темы; настраиваемые — через переменную палитры (--pl-* светлая, --pd-* тёмная) */
function themeVar(key: ColorToken, theme: 'light' | 'dark', indent: string): string {
  const value = colors[key][theme];
  const v = custom.has(key) ? `var(--p${theme === 'light' ? 'l' : 'd'}-${kebab(key)}, ${value})` : value;
  return `${indent}--${kebab(key)}: ${v};`;
}

const block = (theme: 'light' | 'dark', indent: string) => keys.map((k) => themeVar(k, theme, indent)).join('\n');

export function tokensCss(): string {
  return `/* СГЕНЕРИРОВАНО из libs/design-tokens/src/tokens.ts — не править руками: pnpm exec nx run design-tokens:css */

:root {
${block('light', '  ')}
  color-scheme: light;
}

/* тёмная: явный выбор (html[data-theme], ставят настройки и app/telegram-chrome.ts) или система */
:root[data-theme='dark'] {
${block('dark', '  ')}
  color-scheme: dark;
}

@media (prefers-color-scheme: dark) {
  :root:not([data-theme='light']) {
${block('dark', '    ')}
    color-scheme: dark;
  }
}

@theme {
  --font-sans: ${fontFamily.sans.join(', ')};
  --font-display: ${fontFamily.display.join(', ')};

${keys.map((k) => `  --color-${kebab(k)}: var(--${kebab(k)});`).join('\n')}

${Object.entries(radius).map(([k, v]) => `  --radius-${kebab(k)}: ${v}px;`).join('\n')}

${Object.entries(fontSize).map(([k, v]) => `  --text-${kebab(k)}: ${v}px;`).join('\n')}

${Object.entries(tracking).map(([k, v]) => `  --tracking-${kebab(k)}: ${v}em;`).join('\n')}
}
`;
}
