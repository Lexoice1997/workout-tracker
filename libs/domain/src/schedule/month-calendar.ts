// libs/domain/src/schedule/month-calendar.ts — @tracker/domain: календарь месяца — тренировки и попадание в норму ккал.
import type { IsoDate } from '../models';
import { isoWeekday } from './pick-day';

/** Доля отклонения от нормы, которая ещё считается «в норме»: ±10 % */
export const KCAL_TOLERANCE = 0.1;

export type KcalStatus = 'ok' | 'off';
export type WorkoutMark = 'normal' | 'deload';

export interface CalendarDay {
  readonly date: IsoDate;
  readonly day: number;
  readonly workout: WorkoutMark | null;
  readonly kcal: number | null;       // сумма за день; null — еда не записана
  readonly kcalStatus: KcalStatus | null; // null — нет записей или нет нормы
  readonly isToday: boolean;
  readonly isFuture: boolean;
}

export interface CalendarMonth {
  readonly month: string;   // 'YYYY-MM'
  readonly leading: number; // пустых клеток перед 1-м числом (неделя с понедельника)
  readonly days: readonly CalendarDay[];
  readonly workouts: number;    // дней с тренировкой
  readonly daysInNorm: number;  // дней, где ккал в пределах нормы
}

export interface CalendarInput {
  readonly month: string; // 'YYYY-MM'
  readonly today: IsoDate;
  readonly workouts: readonly { readonly date: IsoDate; readonly isDeload: boolean }[];
  readonly meals: readonly { readonly date: IsoDate; readonly kcal: number }[];
  readonly kcalTarget: number | null;
}

/** Попадание в норму: |ккал − норма| ≤ 10 %. Без нормы или без еды — null */
export function kcalStatus(kcal: number | null, target: number | null): KcalStatus | null {
  if (kcal === null || !target || target <= 0) return null;
  return Math.abs(kcal - target) <= target * KCAL_TOLERANCE ? 'ok' : 'off';
}

/** 'YYYY-MM' со сдвигом на n месяцев */
export function shiftMonth(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return d.toISOString().slice(0, 7);
}

export const monthOf = (date: IsoDate): string => date.slice(0, 7);
export const monthFirst = (month: string): IsoDate => `${month}-01`;
export function monthLast(month: string): IsoDate {
  const [y, m] = month.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); // 0-е число следующего = последнее этого
}

export function calendarMonth(input: CalendarInput): CalendarMonth {
  const { month, today } = input;
  const first = monthFirst(month);
  const last = monthLast(month);
  const inMonth = (d: IsoDate) => d >= first && d <= last;

  const marks = new Map<IsoDate, WorkoutMark>();
  for (const w of input.workouts) {
    if (!inMonth(w.date)) continue;
    // обычная тренировка в тот же день важнее разгрузки
    if (!w.isDeload || !marks.has(w.date)) marks.set(w.date, w.isDeload ? 'deload' : 'normal');
  }
  const kcal = new Map<IsoDate, number>();
  for (const m of input.meals) {
    if (!inMonth(m.date) || !(m.kcal >= 0)) continue;
    kcal.set(m.date, (kcal.get(m.date) ?? 0) + m.kcal);
  }

  const count = Number(last.slice(8));
  const days = Array.from({ length: count }, (_, i): CalendarDay => {
    const date = `${month}-${String(i + 1).padStart(2, '0')}`;
    const k = kcal.has(date) ? Math.round(kcal.get(date) ?? 0) : null;
    return {
      date,
      day: i + 1,
      workout: marks.get(date) ?? null,
      kcal: k,
      kcalStatus: kcalStatus(k, input.kcalTarget),
      isToday: date === today,
      isFuture: date > today,
    };
  });

  return {
    month,
    leading: isoWeekday(first) - 1,
    days,
    workouts: marks.size,
    daysInNorm: days.filter((d) => d.kcalStatus === 'ok').length,
  };
}
