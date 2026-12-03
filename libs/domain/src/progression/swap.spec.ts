// libs/domain/src/progression/swap.spec.ts — vitest
import { describe, expect, it } from 'vitest';
import type { Exercise } from '../models';
import { swapCandidates } from './swap';

const ex = (id: string, equipment: Exercise['equipment'], muscle: Exercise['muscle']): Exercise =>
  ({ id, name: id, equipment, defaultStepKg: 2.5, muscle });

const catalog = [
  ex('press-machine', 'machine', 'chest'),
  ex('bench', 'barbell', 'chest'),
  ex('fly-machine', 'machine', 'chest'),
  ex('db-press', 'dumbbell', 'chest'),
  ex('row', 'cable', 'back'),
];

describe('swapCandidates', () => {
  it('та же группа мышц, без самого упражнения', () => {
    expect(swapCandidates(catalog[0], catalog).map((e) => e.id)).not.toContain('press-machine');
    expect(swapCandidates(catalog[0], catalog).map((e) => e.id)).not.toContain('row');
  });

  it('сначала другой снаряд, потом тот же', () => {
    expect(swapCandidates(catalog[0], catalog).map((e) => e.id)).toEqual(['bench', 'db-press', 'fly-machine']);
  });

  it('уже взятые в тренировку не предлагаем', () => {
    expect(swapCandidates(catalog[0], catalog, new Set(['bench'])).map((e) => e.id)).toEqual(['db-press', 'fly-machine']);
  });

  it('своё упражнение без группы — аналогов нет', () => {
    expect(swapCandidates(ex('mine', 'machine', null), catalog)).toEqual([]);
  });
});
