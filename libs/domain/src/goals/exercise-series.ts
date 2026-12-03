// libs/domain/src/goals/exercise-series.ts — @tracker/domain: график одного упражнения по тренировкам (как в Hevy).
// Точка — одна дата тренировки; несколько логов за день (два слота одного упражнения) сливаются в лучшее значение.
import type { IsoDate } from '../models';
import { setWeights } from '../progression/progression';
import { e1rm } from './goal-forecast';
import type { DatedLog } from './weekly-best';

/** heaviest — самый тяжёлый подход, e1rm — расчётный максимум, bestSet — кг × повт. лучшего подхода,
 *  volume — тоннаж за тренировку, reps — больше всего повторов (упражнения со своим весом) */
export type SeriesMetric = 'heaviest' | 'e1rm' | 'bestSet' | 'volume' | 'reps';

export interface SeriesPoint {
  readonly date: IsoDate;
  readonly value: number;
}

const r1 = (n: number) => Math.round(n * 10) / 10;

/** Значение метрики для одного лога; null — в логе нет засчитанного подхода */
function logValue(log: DatedLog, metric: SeriesMetric): number | null {
  const weights = setWeights(log);
  const sets = log.reps.flatMap((reps, i) => (reps > 0 ? [{ reps, kg: weights[i] ?? 0 }] : []));
  if (!sets.length) return null;
  switch (metric) {
    case 'heaviest': return Math.max(...sets.map((s) => s.kg));
    case 'e1rm': return Math.max(...sets.map((s) => (s.kg > 0 ? e1rm(s.kg, s.reps) : 0)));
    case 'bestSet': return Math.max(...sets.map((s) => s.kg * s.reps));
    case 'volume': return sets.reduce((sum, s) => sum + s.kg * s.reps, 0);
    case 'reps': return Math.max(...sets.map((s) => s.reps));
  }
}

/**
 * Точки графика по возрастанию дат, начиная с `from` (включительно).
 * Разгрузку фильтруй до вызова. Для весовых метрик дни без веса (0 кг) пропускаются — иначе график «падает в ноль».
 */
export function exerciseSeries(logs: readonly DatedLog[], metric: SeriesMetric, from?: IsoDate): SeriesPoint[] {
  const byDate = new Map<IsoDate, number>();
  for (const log of logs) {
    if (from && log.date < from) continue;
    const v = logValue(log, metric);
    if (v === null) continue;
    const prev = byDate.get(log.date);
    // объём за день складывается, остальное — лучшее из логов дня
    byDate.set(log.date, prev === undefined ? v : metric === 'volume' ? prev + v : Math.max(prev, v));
  }
  return [...byDate]
    .filter(([, v]) => metric === 'reps' || v > 0)
    .map(([date, v]) => ({ date, value: metric === 'e1rm' || metric === 'heaviest' ? r1(v) : Math.round(v) }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** Упражнение со своим весом (ни одного подхода с килограммами) — показываем повторы, а не килограммы */
export const isBodyweightHistory = (logs: readonly DatedLog[]): boolean =>
  logs.every((l) => setWeights(l).every((kg, i) => kg <= 0 || (l.reps[i] ?? 0) <= 0));
