// libs/design-tokens/src/palettes.ts — наборы основного и дополнительного цвета, которые пользователь выбирает в настройках.
// Значения подобраны так, что текстовые пары держат контраст ≥ 4.5:1 (WCAG AA) — проверяет palettes.spec.ts.
// Первый набор каждого списка — по умолчанию (совпадает с colors в tokens.ts).

export interface PrimaryTokens {
  readonly accent: string; // фон главной кнопки
  readonly onAccent: string; // текст на accent
  readonly onAccentMuted: string; // вторичный текст на accent
  readonly accentText: string; // акцентный текст на surface и soft
  readonly soft: string; // мягкий фон выбранного
}

export interface SecondaryTokens {
  readonly warm: string; // заливки: серия, разгрузка, полоски
  readonly warmSoft: string; // мягкий фон предупреждения
  readonly warmText: string; // текст цветом warm на фоне, surface и warmSoft
}

export interface PaletteSet<T> {
  /** id в профиле и ключ подписи `colors.<id>` */
  readonly id: string;
  readonly light: T;
  readonly dark: T;
}

export const primaryPalettes = [
  {
    id: 'standard',
    light: { accent: '#5b4bff', onAccent: '#ffffff', onAccentMuted: '#edebff', accentText: '#4b3bef', soft: '#eceaff' },
    dark: { accent: '#c6f432', onAccent: '#0e0f10', onAccentMuted: '#3a4a0a', accentText: '#c6f432', soft: '#262f0c' },
  },
  {
    id: 'violet',
    light: { accent: '#5b4bff', onAccent: '#ffffff', onAccentMuted: '#edebff', accentText: '#4b3bef', soft: '#eceaff' },
    dark: { accent: '#a99bff', onAccent: '#0e0f10', onAccentMuted: '#3c336e', accentText: '#b9adff', soft: '#221d3f' },
  },
  {
    id: 'blue',
    light: { accent: '#2563eb', onAccent: '#ffffff', onAccentMuted: '#ecf2ff', accentText: '#1d4ed8', soft: '#e3ecff' },
    dark: { accent: '#60a5fa', onAccent: '#0e0f10', onAccentMuted: '#1d385c', accentText: '#7cb6ff', soft: '#15253d' },
  },
  {
    id: 'teal',
    light: { accent: '#0f766e', onAccent: '#ffffff', onAccentMuted: '#d2f2ed', accentText: '#0f766e', soft: '#d9f5f0' },
    dark: { accent: '#2dd4bf', onAccent: '#0e0f10', onAccentMuted: '#134e48', accentText: '#5eead4', soft: '#0f2e2b' },
  },
  {
    id: 'green',
    light: { accent: '#15803d', onAccent: '#ffffff', onAccentMuted: '#e8faee', accentText: '#166534', soft: '#dcfce7' },
    dark: { accent: '#4ade80', onAccent: '#0e0f10', onAccentMuted: '#14532d', accentText: '#4ade80', soft: '#10291a' },
  },
  {
    id: 'lime',
    light: { accent: '#84cc16', onAccent: '#17171c', onAccentMuted: '#36500a', accentText: '#4b780f', soft: '#ecfccb' },
    dark: { accent: '#c6f432', onAccent: '#0e0f10', onAccentMuted: '#3a4a0a', accentText: '#c6f432', soft: '#262f0c' },
  },
  {
    id: 'orange',
    light: { accent: '#c2410c', onAccent: '#ffffff', onAccentMuted: '#ffefe0', accentText: '#c0400c', soft: '#ffedd5' },
    dark: { accent: '#fb923c', onAccent: '#0e0f10', onAccentMuted: '#5a2e10', accentText: '#fdba74', soft: '#3a2214' },
  },
  {
    id: 'pink',
    light: { accent: '#be185d', onAccent: '#ffffff', onAccentMuted: '#fbd8e9', accentText: '#be185d', soft: '#fce7f3' },
    dark: { accent: '#f472b6', onAccent: '#0e0f10', onAccentMuted: '#5c1f3f', accentText: '#f9a8d4', soft: '#3a1428' },
  },
] as const satisfies readonly PaletteSet<PrimaryTokens>[];

export const secondaryPalettes = [
  {
    id: 'orange',
    light: { warm: '#d9541e', warmSoft: '#ffe9de', warmText: '#b64719' },
    dark: { warm: '#ff8a50', warmSoft: '#3a2216', warmText: '#ff8a50' },
  },
  {
    id: 'amber',
    light: { warm: '#a16207', warmSoft: '#fef3c7', warmText: '#9b5e07' },
    dark: { warm: '#fbbf24', warmSoft: '#3a2c0c', warmText: '#fbbf24' },
  },
  {
    id: 'red',
    light: { warm: '#dc2626', warmSoft: '#fee2e2', warmText: '#c82323' },
    dark: { warm: '#f87171', warmSoft: '#3b1717', warmText: '#f87171' },
  },
  {
    id: 'pink',
    light: { warm: '#be185d', warmSoft: '#fce7f3', warmText: '#be185d' },
    dark: { warm: '#f472b6', warmSoft: '#3a1428', warmText: '#f472b6' },
  },
  {
    id: 'violet',
    light: { warm: '#7c3aed', warmSoft: '#ede9fe', warmText: '#7c3aed' },
    dark: { warm: '#a78bfa', warmSoft: '#221a3d', warmText: '#a78bfa' },
  },
  {
    id: 'blue',
    light: { warm: '#2563eb', warmSoft: '#dbeafe', warmText: '#235edf' },
    dark: { warm: '#60a5fa', warmSoft: '#15253d', warmText: '#60a5fa' },
  },
  {
    id: 'green',
    light: { warm: '#15803d', warmSoft: '#dcfce7', warmText: '#157d3c' },
    dark: { warm: '#4ade80', warmSoft: '#10291a', warmText: '#4ade80' },
  },
] as const satisfies readonly PaletteSet<SecondaryTokens>[];
