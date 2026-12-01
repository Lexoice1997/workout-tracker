// libs/domain/src/progression/progression.ts — @tracker/domain, чистые функции
import type { IsoDate, PlanSlot, SetLog } from '../models';

export type Decision = 'add' | 'hold' | 'add-reps';

export interface Plan {
  readonly weightKg: number | null; // null — нет ни истории, ни start_kg
  readonly sets: number;
  readonly isDeload: boolean;
}

const DAY_MS = 86_400_000;

/** Неделя цикла с 1. 'YYYY-MM-DD' парсится как UTC-полночь, поэтому переход на летнее время не сдвигает счёт. */
export function cycleWeek(cycleStart: IsoDate, date: IsoDate): number {
  return Math.floor((Date.parse(date) - Date.parse(cycleStart)) / DAY_MS / 7) + 1;
}

export const isDeloadWeek = (week: number, every: number): boolean =>
  week > 0 && week % every === 0;

/** 85 × 0,9 = 76,5 при шаге 2,5 → 75. toFixed убирает хвосты float. */
export function roundDownToStep(kg: number, step: number): number {
  return Number((Math.floor(kg / step + 1e-9) * step).toFixed(2));
}

/** Вес каждого подхода: из weights, а у старых записей — один weightKg на все */
export const setWeights = (log: Pick<SetLog, 'weightKg' | 'reps' | 'weights'>): readonly number[] =>
  log.weights && log.weights.length === log.reps.length ? log.weights : log.reps.map(() => log.weightKg);

export function decide(ex: PlanSlot, last: SetLog): Decision {
  const done = last.reps.slice(0, ex.sets);
  const weights = setWeights(last);
  // подход легче рабочего веса верх диапазона не засчитывает
  const allTop = done.length === ex.sets && done.every((r, i) => r >= ex.repMax && (weights[i] ?? 0) >= last.weightKg);
  if (!allTop) return 'hold';
  return ex.stepKg === null ? 'add-reps' : 'add';
}

/**
 * Лог слота, который ещё относится к его упражнению.
 * Упражнение в слоте заменили (жим ногами → гакк) — старый лог прогрессию не задаёт: старт заново с start_kg.
 */
export const relevantLast = (ex: PlanSlot, log: SetLog | null): SetLog | null =>
  log !== null && log.exerciseId === ex.exerciseId ? log : null;

/** @param lastNormal последний лог слота вне разгрузочной недели */
export function nextPlan(ex: PlanSlot, lastNormalRaw: SetLog | null, deload: boolean): Plan {
  const lastNormal = relevantLast(ex, lastNormalRaw);
  const base = lastNormal
    ? lastNormal.weightKg + (decide(ex, lastNormal) === 'add' ? (ex.stepKg ?? 0) : 0)
    : ex.startKg;

  if (!deload) return { weightKg: base, sets: ex.sets, isDeload: false };

  return {
    weightKg: base === null ? null : roundDownToStep(base * 0.9, ex.stepKg ?? 0.5),
    sets: ex.sets, // подходов столько же, сколько в программе: разгружаем только вес
    isDeload: true,
  };
}
