// libs/design-tokens/src/tokens.ts — единый источник дизайн-токенов: веб (через сгенерированный CSS) и React Native (импорт как есть).
// Меняешь значение здесь → `pnpm exec nx run design-tokens:css` → CSS обновится; тест не даст забыть.
// Цвета — семантика («поверхность», «акцент»), а не «синий»: тема и палитра пользователя меняют значения, не имена.
import { primaryPalettes, secondaryPalettes } from './palettes.ts';

const [primary] = primaryPalettes; // наборы по умолчанию: настраиваемые цвета берутся из них
const [secondary] = secondaryPalettes;

/** Пара значений для светлой и тёмной темы */
export interface ThemePair {
  readonly light: string;
  readonly dark: string;
}

/** Семантические цвета. Ключи camelCase → CSS-переменные kebab-case: `onAccent` → `--on-accent`, класс `text-on-accent` */
export const colors = {
  bg: { light: '#f5f6fa', dark: '#0e0f10' }, // фон экрана
  surface: { light: '#ffffff', dark: '#1a1c1f' }, // карточка
  surface2: { light: '#f0f1f5', dark: '#2a2d31' }, // вложенный блок, поле ввода
  ink: { light: '#17171c', dark: '#f2f2f2' }, // основной текст
  muted: { light: '#5e6070', dark: '#a0a4a9' }, // вторичный текст
  line: { light: '#e6e7ee', dark: '#2a2d31' }, // разделители и рамки
  accent: { light: primary.light.accent, dark: primary.dark.accent }, // главная кнопка, активное
  onAccent: { light: primary.light.onAccent, dark: primary.dark.onAccent }, // текст на accent
  onAccentMuted: { light: primary.light.onAccentMuted, dark: primary.dark.onAccentMuted }, // вторичный текст на accent
  accentText: { light: primary.light.accentText, dark: primary.dark.accentText }, // акцентный текст на surface
  soft: { light: primary.light.soft, dark: primary.dark.soft }, // мягкий фон акцента (выбранный вариант)
  track: { light: '#d5d6de', dark: '#3a3d42' }, // дорожка прогресса
  scrim: { light: 'rgba(23, 23, 28, 0.45)', dark: 'rgba(0, 0, 0, 0.6)' }, // затемнение под шторкой
  warm: { light: secondary.light.warm, dark: secondary.dark.warm }, // второй цвет: заливки (серия, разгрузка)
  warmSoft: { light: secondary.light.warmSoft, dark: secondary.dark.warmSoft }, // фон предупреждения
  warmText: { light: secondary.light.warmText, dark: secondary.dark.warmText }, // текст цветом warm
  goodBg: { light: '#e3f5ea', dark: '#16301f' }, // успех
  goodLabel: { light: '#1d6b3a', dark: '#7fe0a2' },
  goodText: { light: '#123d22', dark: '#e3f8ea' },
  water: { light: '#2f86f6', dark: '#5aaeff' }, // вода — голубая в любой палитре
  danger: { light: '#c81e1e', dark: '#ff7a7a' }, // удаление, ошибки
  dangerSoft: { light: '#fdecec', dark: '#3a1717' },
} as const satisfies Record<string, ThemePair>;

export type ColorToken = keyof typeof colors;

/**
 * Цвета, которые пользователь меняет в настройках (основной и дополнительный).
 * В вебе — `var(--pl-<имя>, значение)` / `var(--pd-<имя>, значение)`, их ставит `shared/lib/palette.ts`.
 */
export const customizableColors = [
  'accent', 'onAccent', 'onAccentMuted', 'accentText', 'soft', 'warm', 'warmSoft', 'warmText',
] as const satisfies readonly ColorToken[];

/** Скругления, px. Имя — роль элемента: `rounded-card`, `rounded-control` */
export const radius = {
  field: 10, // поле ввода внутри карточки (кг, повторы)
  icon: 11, // плашка с иконкой size-9
  chip: 12, // компактная кнопка h-9/size-10, бейдж
  control: 14, // кнопка, вариант выбора, сегмент
  inset: 16, // вложенный блок в карточке, поле формы
  tile: 18, // большая кнопка h-14, плитка, всплывашка
  card: 20, // карточка экрана
  hero: 24, // главный баннер
} as const satisfies Record<string, number>;

/** Размеры шрифта, px. Высота строки наследуется (1.5) — где нужна другая, ставится `leading-*` рядом */
export const fontSize = {
  micro: 10, // подписи осей, бейджи
  label: 11, // ПОДПИСЬ СЕКЦИИ: uppercase + tracking-label
  caption: 13, // вторичный текст, подсказки
  body: 15, // основной текст в карточках
  title: 17, // заголовок карточки
  headline: 22,
  displaySm: 26,
  display: 28, // заголовок экрана (font-display)
  hero: 40, // крупная цифра
  heroLg: 44,
} as const satisfies Record<string, number>;

/** Межбуквенный интервал, em */
export const tracking = {
  label: 0.06, // uppercase-подписи
} as const satisfies Record<string, number>;

/** Шрифты: Manrope — текст, Unbounded — цифры и заголовки (`font-display`) */
export const fontFamily = {
  sans: ["'Manrope Variable'", 'Manrope', 'system-ui', 'sans-serif'],
  display: ["'Unbounded Variable'", 'Unbounded', "'Manrope Variable'", 'sans-serif'],
} as const satisfies Record<string, readonly string[]>;

/** Минимальная тап-цель, px (h-11 / size-11) */
export const minTapTarget = 44;
