// libs/domain/src/coach/workout-review.spec.ts — vitest
import { describe, expect, it } from 'vitest';
import type { PlanSlot, SetLog } from '../models';
import { workoutReview, type ReviewCard } from './workout-review';

const slot = (p: Partial<PlanSlot> = {}): PlanSlot => ({
  id: 's1', dayId: 'd', exerciseId: 'bench', name: 'Жим лёжа', sets: 3, repMin: 6, repMax: 8,
  stepKg: 2.5, startKg: 60, isMain: true, ...p,
});
const log = (weightKg: number, reps: number[], p: Partial<SetLog> = {}): SetLog => ({
  id: 'l', workoutId: 'w', slotId: 's1', exerciseId: 'bench', repMin: 6, repMax: 8, weightKg, reps, ...p,
});
const card = (logged: SetLog | null, last: SetLog | null = null, s = slot()): ReviewCard => ({ slot: s, last, logged });

describe('workoutReview', () => {
  it('все подходы в верх диапазона → +шаг в следующий раз', () => {
    const r = workoutReview({ cards: [card(log(80, [8, 8, 8]))], bestBefore: {}, isDeload: false });
    expect(r.tips).toContainEqual({ kind: 'add-weight', exercise: 'Жим лёжа', nextKg: 82.5 });
  });

  it('новый e1RM выше прошлого → рекорд первым советом', () => {
    const r = workoutReview({ cards: [card(log(80, [8, 8, 8]))], bestBefore: { bench: 95 }, isDeload: false });
    expect(r.tips[0]).toMatchObject({ kind: 'pr', exercise: 'Жим лёжа', prev: 95 });
    expect(r.prCount).toBe(1);
  });

  it('без истории рекорд не объявляем', () =>
    expect(workoutReview({ cards: [card(log(80, [8, 8, 8]))], bestBefore: { bench: null }, isDeload: false }).prCount).toBe(0));

  it('больше половины подходов ниже нижней границы → тяжеловато, без «прибавь»', () => {
    const r = workoutReview({ cards: [card(log(90, [5, 4, 6]))], bestBefore: {}, isDeload: false });
    expect(r.tips).toEqual([{ kind: 'too-heavy', exercise: 'Жим лёжа', weightKg: 90, repMin: 6 }]);
  });

  it('объём к прошлому разу: +20%', () => {
    const r = workoutReview({ cards: [card(log(60, [8, 8, 8]), log(50, [8, 8, 8]))], bestBefore: {}, isDeload: false });
    expect(r.tips).toContainEqual({ kind: 'volume', deltaPct: 20 });
    expect(r.volumeKg).toBe(1440);
    expect(r.setsDone).toBe(3);
  });

  it('объём ±4% — не шумим', () => {
    const r = workoutReview({ cards: [card(log(52, [7, 7, 7]), log(50, [7, 7, 7]))], bestBefore: {}, isDeload: false });
    expect(r.tips.some((t) => t.kind === 'volume')).toBe(false);
  });

  it('незаписанные упражнения считаются пропущенными', () => {
    const r = workoutReview({ cards: [card(log(80, [7, 7, 7])), card(null), card(log(0, [0]))], bestBefore: {}, isDeload: false });
    expect(r.tips).toContainEqual({ kind: 'skipped', count: 2 });
  });

  it('разгрузка: без советов прибавить, но с пометкой', () => {
    const r = workoutReview({ cards: [card(log(70, [8, 8, 8]))], bestBefore: {}, isDeload: true });
    expect(r.tips).toEqual([{ kind: 'deload' }]);
  });

  it('свой вес без шага → добавить повтор', () => {
    const pullups = slot({ name: 'Подтягивания', exerciseId: 'pull', stepKg: null });
    const r = workoutReview({ cards: [card(log(0, [8, 8, 8], { exerciseId: 'pull' }), null, pullups)], bestBefore: {}, isDeload: false });
    expect(r.tips).toContainEqual({ kind: 'add-reps', exercise: 'Подтягивания' });
  });
});
