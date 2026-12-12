// libs/domain/src/date/iso-date.ts — @tracker/domain: «сегодня» и арифметика над 'YYYY-MM-DD'.
// Одна реализация на веб и будущий React Native: две версии «сегодня» рано или поздно разойдутся на час.
// Арифметика — в UTC специально: new Date('2026-11-08') в Ташкенте (UTC+5) + локальные геттеры = сдвиг на день.
import type { IsoDate } from '../models';

const parse = (iso: IsoDate): Date => new Date(`${iso}T00:00:00Z`);
const toIso = (d: Date): IsoDate => d.toISOString().slice(0, 10);

/** Дата в поясе устройства, а не UTC: в 02:00 по Ташкенту toISOString() дал бы ещё вчера */
export const todayLocal = (d = new Date()): IsoDate => new Intl.DateTimeFormat('en-CA').format(d); // en-CA → 'YYYY-MM-DD'

export const isIso = (s: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(parse(s).getTime());

export function addDays(iso: IsoDate, days: number): IsoDate {
  const d = parse(iso);
  d.setUTCDate(d.getUTCDate() + days);
  return toIso(d);
}

/** +1 месяц от 31 января → 28/29 февраля, а не 3 марта, как у Date */
export function addMonths(iso: IsoDate, months: number): IsoDate {
  const [y, m, day] = iso.split('-').map(Number) as [number, number, number];
  const first = new Date(Date.UTC(y, m - 1 + months, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  first.setUTCDate(Math.min(day, last));
  return toIso(first);
}

/** 0 = понедельник … 6 = воскресенье */
export const weekdayMon0 = (iso: IsoDate): number => (parse(iso).getUTCDay() + 6) % 7;

/** Ограничить датой min/max (строки ISO сравниваются лексикографически корректно) */
export const clampIso = (iso: IsoDate, min: IsoDate | null, max: IsoDate | null): IsoDate =>
  min !== null && iso < min ? min : max !== null && iso > max ? max : iso;

/** Номер дня от 1970-01-01: одна и та же дата → одно число на любом устройстве и в любом поясе */
export const dayNumber = (iso: IsoDate): number => Math.round(parse(iso).getTime() / 86_400_000);

/** «Что-то дня» из списка длиной count: весь день одно и то же, назавтра — следующее по кругу */
export const dailyIndex = (iso: IsoDate, count: number): number =>
  count > 0 ? ((dayNumber(iso) % count) + count) % count : 0;
