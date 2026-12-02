// libs/domain/src/goals/records.spec.ts — vitest
import { describe, expect, it } from 'vitest';
import { personalRecords, type RecordLog } from './records';

const bench = (date: string, weightKg: number, reps: number[], weights?: number[]): RecordLog =>
  ({ date, exerciseId: 'bench', exercise: 'Жим лёжа', weightKg, reps, weights });
const pullups = (date: string, reps: number[]): RecordLog =>
  ({ date, exerciseId: 'pull', exercise: 'Подтягивания', weightKg: 0, reps });

describe('personalRecords', () => {
  it('лучший e1RM, самый тяжёлый подход и объём — с датами', () => {
    const [r] = personalRecords([bench('2026-11-01', 80, [8, 8, 8]), bench('2026-11-08', 90, [3, 3])]);
    expect(r.bestE1rm).toEqual({ kg: 80, reps: 8, date: '2026-11-01', e1rm: 101.3 }); // 80 × 1,267 > 90 × 1,1
    expect(r.heaviest).toEqual({ kg: 90, reps: 3, date: '2026-11-08' });
    expect(r.bestVolume).toEqual({ kg: 1920, date: '2026-11-01' });
    expect(r.sessions).toBe(2);
    expect(r.lastDate).toBe('2026-11-08');
  });

  it('у каждого подхода свой вес — считаем по нему', () => {
    const [r] = personalRecords([bench('2026-11-01', 100, [2, 12], [100, 80])]);
    expect(r.bestE1rm?.kg).toBe(80); // 80 × (1 + 12/30) = 112 > 100 × (1 + 2/30) = 106,7
    expect(r.heaviest).toEqual({ kg: 100, reps: 2, date: '2026-11-01' });
  });

  it('свой вес: без e1RM, рекорд — повторы; в списке после упражнений с весом', () => {
    const list = personalRecords([pullups('2026-11-02', [10, 12, 9]), bench('2026-11-01', 60, [5])]);
    expect(list.map((r) => r.exerciseId)).toEqual(['bench', 'pull']);
    expect(list[1]).toMatchObject({ bestE1rm: null, heaviest: null, bestVolume: null, mostReps: { reps: 12, date: '2026-11-02' } });
  });

  it('лог без повторов не считается', () => expect(personalRecords([bench('2026-11-01', 80, [0, 0])])).toEqual([]));
});
