// libs/domain/src/coach/weekly-facts.spec.ts — vitest
import { describe, expect, it } from 'vitest';
import { reportWeek, weeklyFacts, type WeeklyInput, type WeeklyWorkout } from './weekly-facts';

const w = (date: string, weightKg: number, reps: number[], isDeload = false): WeeklyWorkout => ({
  date, isDeload, logs: [{ exerciseId: 'bench', exercise: 'Жим лёжа', weightKg, reps }],
});

const base: WeeklyInput = {
  weekStart: '2026-11-23', // понедельник
  goal: 'muscle',
  plannedPerWeek: 3,
  workouts: [],
  meals: [],
  targets: { kcal: 2500, protein: 150 },
  bodyWeights: [],
};

describe('weeklyFacts', () => {
  it('тренировки недели, объём и прошлая неделя', () => {
    const f = weeklyFacts({
      ...base,
      workouts: [w('2026-11-24', 80, [8, 8]), w('2026-11-27', 80, [8, 8, 8]), w('2026-11-18', 75, [8, 8]), w('2026-11-30', 90, [5])],
    });
    expect(f.weekEnd).toBe('2026-11-29');
    expect(f.training).toMatchObject({ planned: 3, done: 2, sets: 5, volumeKg: 3200, prevVolumeKg: 1200, deload: false });
  });

  it('рекорд: e1RM недели выше всего, что было раньше', () => {
    const f = weeklyFacts({ ...base, workouts: [w('2026-11-24', 85, [8]), w('2026-11-10', 80, [8])] });
    expect(f.training.prs).toEqual([{ exercise: 'Жим лёжа', e1rm: 107.7, prev: 101.3 }]);
  });

  it('просадка больше 5% к трём прошлым неделям', () => {
    const f = weeklyFacts({ ...base, workouts: [w('2026-11-24', 70, [6]), w('2026-11-17', 80, [8])] });
    expect(f.training.dropped).toEqual(['Жим лёжа']);
  });

  it('питание: средние только по записанным дням', () => {
    const meal = (date: string, kcal: number, protein: number) => ({ date, totals: { kcal, protein, fat: 0, carbs: 0 } });
    const f = weeklyFacts({
      ...base,
      meals: [meal('2026-11-23', 1200, 70), meal('2026-11-23', 1300, 70), meal('2026-11-24', 3000, 100), meal('2026-11-30', 9999, 999)],
    });
    expect(f.nutrition).toEqual({
      daysLogged: 2, avgKcal: 2750, kcalTarget: 2500, avgProtein: 120, proteinTarget: 150,
      proteinDaysHit: 1, kcalDaysOver: 1, kcalDaysUnder: 0,
    });
  });

  it('вес: последний замер недели против последнего до неё', () => {
    const f = weeklyFacts({
      ...base,
      bodyWeights: [{ date: '2026-11-01', weightKg: 80 }, { date: '2026-11-20', weightKg: 79.4 }, { date: '2026-11-28', weightKg: 78.9 }],
    });
    expect(f.body).toEqual({ weightKg: 78.9, weightChangeKg: -0.5 });
  });

  it('за неделю не взвешивался — изменения нет', () =>
    expect(weeklyFacts({ ...base, bodyWeights: [{ date: '2026-11-20', weightKg: 79 }] }).body).toEqual({ weightKg: 79, weightChangeKg: null }));
});

describe('reportWeek', () => {
  it('воскресенье вечером — текущая неделя', () => expect(reportWeek('2026-11-29', 19)).toBe('2026-11-23'));
  it('воскресенье днём — прошлая', () => expect(reportWeek('2026-11-29', 12)).toBe('2026-11-16'));
  it('среда — прошлая неделя', () => expect(reportWeek('2026-11-25', 10)).toBe('2026-11-16'));
});
