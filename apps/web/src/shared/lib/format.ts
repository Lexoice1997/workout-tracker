// apps/web/src/shared/lib/format.ts — форматирование для UI на языке интерфейса (ru: десятичная запятая, en: точка)
import { LOCALE } from '@web/shared/i18n';

// LOCALE известен сразу при загрузке модуля — Intl-форматтеры можно держать в константах
const KG = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 2 });
const INT = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 0 });

/** 1710 → «1 710» (en: «1,710») */
export const formatInt = (n: number): string => INT.format(n);

/** 72.5 → «72,5» */
export const formatKg = (kg: number): string => KG.format(kg);

/** 4, 8, 10 → «4 × 8–10»; 3, 15, 15 → «3 × 15» */
export const formatScheme = (sets: number, repMin: number, repMax: number): string =>
  `${sets} × ${repMin === repMax ? repMin : `${repMin}–${repMax}`}`;

/** [6, 6, 6, 5] → «6 · 6 · 6 · 5» */
export const formatReps = (reps: readonly number[]): string => reps.join(' · ');

/**
 * Подходы с весом: один вес — «85 × 6 · 6 · 5», разный — «85×6 · 80×8», свой вес — «12 · 10».
 * weights нет — все подходы с weightKg (старые записи).
 */
export function formatSets(log: { readonly weightKg: number; readonly reps: readonly number[]; readonly weights?: readonly number[] | null }): string {
  const weights = log.weights && log.weights.length === log.reps.length ? log.weights : log.reps.map(() => log.weightKg);
  if (weights.every((w) => w === 0)) return formatReps(log.reps);
  if (weights.every((w) => w === weights[0])) return `${formatKg(weights[0] ?? 0)} × ${formatReps(log.reps)}`;
  return log.reps.map((r, i) => `${formatKg(weights[i] ?? 0)}×${r}`).join(' · ');
}

// 2024-01-01 — понедельник: от него берём короткие названия дней на языке интерфейса
const WEEKDAY_SHORT = new Intl.DateTimeFormat(LOCALE, { weekday: 'short', timeZone: 'UTC' });
const WEEKDAYS_SHORT = Array.from({ length: 7 }, (_, i) => {
  const s = WEEKDAY_SHORT.format(new Date(Date.UTC(2024, 0, 1 + i))).replace('.', '');
  return s.charAt(0).toLocaleUpperCase(LOCALE) + s.slice(1);
});

/** ISO 1–7 → «Пн»…«Вс» (en: Mon…Sun) */
export const weekdayShort = (iso: number | null): string => (iso === null ? '—' : (WEEKDAYS_SHORT.at(iso - 1) ?? '—'));

const DATE_LABEL = new Intl.DateTimeFormat(LOCALE, { weekday: 'short', day: 'numeric', month: 'long', timeZone: 'UTC' });

/** '2026-11-07' → «сб, 7 ноября». UTC — потому что строка без времени и парсится как UTC-полночь */
export const formatDateLabel = (date: string): string => DATE_LABEL.format(new Date(`${date}T00:00:00Z`));

const DAY_MONTH = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'long', timeZone: 'UTC' });
const parts = (date: string) => DAY_MONTH.formatToParts(new Date(`${date}T00:00:00Z`));
const dayOf = (date: string) => parts(date).find((p) => p.type === 'day')?.value ?? '';

/** Отдых: 90 → «1:30» */
export const formatRest = (sec: number): string => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

/** «2–8 ноября»; через месяц — «26 октября – 1 ноября» */
export function formatWeekRange(start: string, end: string): string {
  const sameMonth = start.slice(0, 7) === end.slice(0, 7);
  return sameMonth
    ? `${dayOf(start)}–${DAY_MONTH.format(new Date(`${end}T00:00:00Z`))}`
    : `${DAY_MONTH.format(new Date(`${start}T00:00:00Z`))} – ${DAY_MONTH.format(new Date(`${end}T00:00:00Z`))}`;
}
