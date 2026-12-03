// libs/domain/src/goals/exercise-series.spec.ts — график упражнения по тренировкам
import { describe, expect, it } from 'vitest';
import { exerciseSeries, isBodyweightHistory } from './exercise-series';
import type { DatedLog } from './weekly-best';

const log = (date: string, weightKg: number, reps: number[], weights?: number[]): DatedLog =>
  ({ date: date as DatedLog['date'], weightKg, reps, weights: weights ?? null });

describe('exerciseSeries', () => {
  it('самый тяжёлый подход учитывает вес каждого подхода', () => {
    expect(exerciseSeries([log('2026-11-01', 80, [5, 5], [70, 80])], 'heaviest')).toEqual([{ date: '2026-11-01', value: 80 }]);
  });

  it('подход с нулём повторов не засчитывается', () => {
    expect(exerciseSeries([log('2026-11-01', 100, [0, 5], [100, 90])], 'heaviest')).toEqual([{ date: '2026-11-01', value: 90 }]);
  });

  it('e1RM — лучший расчётный максимум за тренировку', () => {
    const [p] = exerciseSeries([log('2026-11-01', 100, [5])], 'e1rm');
    expect(p?.value).toBeGreaterThan(100);
  });

  it('лучший подход — максимум кг × повторы', () => {
    expect(exerciseSeries([log('2026-11-01', 60, [10, 8], [60, 70])], 'bestSet')).toEqual([{ date: '2026-11-01', value: 600 }]);
  });

  it('объём складывает все подходы и логи одного дня', () => {
    const logs = [log('2026-11-01', 50, [10, 10]), log('2026-11-01', 20, [10])];
    expect(exerciseSeries(logs, 'volume')).toEqual([{ date: '2026-11-01', value: 1200 }]);
  });

  it('два лога за день по весу — берём лучший', () => {
    const logs = [log('2026-11-01', 50, [10]), log('2026-11-01', 60, [6])];
    expect(exerciseSeries(logs, 'heaviest')).toEqual([{ date: '2026-11-01', value: 60 }]);
  });

  it('точки по возрастанию дат и не раньше from', () => {
    const logs = [log('2026-11-10', 60, [5]), log('2026-10-01', 50, [5]), log('2026-11-03', 55, [5])];
    expect(exerciseSeries(logs, 'heaviest', '2026-11-01' as DatedLog['date']).map((p) => p.date)).toEqual(['2026-11-03', '2026-11-10']);
  });

  it('для весовых метрик дни без веса пропускаются', () => {
    expect(exerciseSeries([log('2026-11-01', 0, [12])], 'heaviest')).toEqual([]);
  });

  it('повторы считаются и без веса', () => {
    expect(exerciseSeries([log('2026-11-01', 0, [12, 15])], 'reps')).toEqual([{ date: '2026-11-01', value: 15 }]);
  });
});

describe('isBodyweightHistory', () => {
  it('без килограммов — упражнение со своим весом', () => {
    expect(isBodyweightHistory([log('2026-11-01', 0, [10, 12])])).toBe(true);
  });

  it('хотя бы один подход с весом — весовое', () => {
    expect(isBodyweightHistory([log('2026-11-01', 0, [10]), log('2026-11-02', 10, [8])])).toBe(false);
  });
});
