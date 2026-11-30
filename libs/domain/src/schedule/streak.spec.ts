import { describe, expect, it } from 'vitest';
import { trainingStreak } from './streak';

// 2026-11-30 — понедельник
describe('trainingStreak', () => {
  it('считает полные недели подряд до текущей', () => {
    const dates = ['2026-11-23', '2026-11-25', '2026-11-16', '2026-11-18', '2026-11-04'];
    const s = trainingStreak(dates, 2, '2026-11-30');
    expect(s.weeks).toBe(2); // недели 16.11 и 23.11; неделя 2.11 — одна тренировка, серия обрывается
    expect(s.thisWeek).toBe(0);
  });

  it('текущая неделя входит в серию, только когда план выполнен', () => {
    const dates = ['2026-11-23', '2026-11-25', '2026-12-01', '2026-12-03'];
    expect(trainingStreak(dates, 2, '2026-12-03').weeks).toBe(2);
    expect(trainingStreak(dates.slice(0, 3), 2, '2026-12-03').weeks).toBe(1);
  });

  it('две тренировки в один день — одна', () => {
    const s = trainingStreak(['2026-11-24', '2026-11-24'], 2, '2026-11-30');
    expect(s.weeks).toBe(0);
  });

  it('recent: последние недели, текущая — последней', () => {
    const s = trainingStreak(['2026-11-23', '2026-11-30'], 1, '2026-11-30', 3);
    expect(s.recent).toEqual([false, true, true]);
  });

  it('будущие даты не учитывает', () => {
    expect(trainingStreak(['2026-12-10'], 1, '2026-11-30').thisWeek).toBe(0);
  });
});
