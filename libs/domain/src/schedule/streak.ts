// libs/domain/src/schedule/streak.ts — @tracker/domain: серия недель без пропусков
import type { IsoDate } from '../models';
import { weekStart } from './week';

const DAY_MS = 86_400_000;
const shiftWeeks = (monday: IsoDate, weeks: number): IsoDate =>
  new Date(Date.parse(monday) + weeks * 7 * DAY_MS).toISOString().slice(0, 10);

export interface Streak {
  /** Недель подряд, где тренировок было не меньше плана. Текущая неделя считается, только если план уже выполнен */
  readonly weeks: number;
  /** Тренировок на текущей неделе */
  readonly thisWeek: number;
  readonly perWeek: number;
  /** Последние недели по порядку (старые → текущая): выполнен ли план */
  readonly recent: readonly boolean[];
}

/**
 * @param dates даты тренировок (несколько в один день считаются одной)
 * @param perWeek сколько тренировок в неделю по программе
 * @param window сколько последних недель вернуть в recent
 */
export function trainingStreak(dates: readonly IsoDate[], perWeek: number, today: IsoDate, window = 6): Streak {
  const counts = new Map<IsoDate, number>();
  for (const d of new Set(dates)) {
    if (d > today) continue;
    const w = weekStart(d);
    counts.set(w, (counts.get(w) ?? 0) + 1);
  }
  const need = Math.max(1, perWeek);
  const met = (monday: IsoDate) => (counts.get(monday) ?? 0) >= need;

  const current = weekStart(today);
  const thisWeek = counts.get(current) ?? 0;

  let weeks = 0;
  for (let w = shiftWeeks(current, -1); met(w); w = shiftWeeks(w, -1)) weeks++;
  if (thisWeek >= need) weeks++;

  const recent = Array.from({ length: window }, (_, i) => met(shiftWeeks(current, i - window + 1)));
  return { weeks, thisWeek, perWeek: need, recent };
}
