// libs/domain/src/nutrition/weight-kcal.spec.ts — vitest
import { describe, expect, it } from 'vitest';
import { weightKcalTrend } from './weight-kcal';

const TODAY = '2026-12-03'; // четверг; неделя с понедельника 2026-11-30

describe('weightKcalTrend', () => {
  it('недели с понедельника, последняя — текущая', () => {
    const { weeks } = weightKcalTrend([], [], TODAY, 3);
    expect(weeks.map((w) => w.start)).toEqual(['2026-11-16', '2026-11-23', '2026-11-30']);
  });

  it('ккал: сумма приёмов за день, среднее по дням с едой — пустой день не ноль', () => {
    const meals = [
      { date: '2026-11-30', kcal: 800 }, { date: '2026-11-30', kcal: 1200 }, // 2000
      { date: '2026-12-02', kcal: 2400 },
    ];
    const [week] = weightKcalTrend([], meals, TODAY, 1).weeks;
    expect(week).toMatchObject({ kcal: 2200, days: 2 });
  });

  it('вес — средний за неделю', () => {
    const weights = [{ date: '2026-11-30', weightKg: 80 }, { date: '2026-12-02', weightKg: 79.5 }];
    expect(weightKcalTrend(weights, [], TODAY, 1).weeks[0]?.weightKg).toBe(79.8);
  });

  it('изменение веса: последняя неделя с замером минус первая', () => {
    const weights = [{ date: '2026-11-17', weightKg: 81 }, { date: '2026-12-01', weightKg: 79.8 }];
    expect(weightKcalTrend(weights, [], TODAY, 3).weightDelta).toBe(-1.2);
  });

  it('замер только в одной неделе — изменения нет', () => {
    expect(weightKcalTrend([{ date: '2026-12-01', weightKg: 80 }], [], TODAY, 3).weightDelta).toBeNull();
  });

  it('средние ккал за период — по всем дням с едой; записи вне периода и из будущего не считаются', () => {
    const meals = [
      { date: '2026-11-18', kcal: 2000 }, { date: '2026-12-01', kcal: 2600 },
      { date: '2026-10-01', kcal: 9000 }, { date: '2026-12-04', kcal: 9000 },
    ];
    expect(weightKcalTrend([], meals, TODAY, 3).avgKcal).toBe(2300);
  });
});
