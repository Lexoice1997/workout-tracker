// libs/domain/src/progression/warmup.spec.ts — vitest
import { describe, expect, it } from 'vitest';
import { platesPerSide, warmupSets } from './warmup';

describe('warmupSets', () => {
  it('100 кг: гриф × 10, 50 × 5, 70 × 3, 85 × 2', () =>
    expect(warmupSets(100)).toEqual([
      { weightKg: 20, reps: 10 }, { weightKg: 50, reps: 5 }, { weightKg: 70, reps: 3 }, { weightKg: 85, reps: 2 },
    ]));

  it('веса округляются вниз до 2,5 кг', () =>
    expect(warmupSets(82.5).map((s) => s.weightKg)).toEqual([20, 40, 57.5, 70]));

  it('лёгкий рабочий вес: веса не повторяются и легче рабочего', () =>
    expect(warmupSets(30)).toEqual([{ weightKg: 20, reps: 10 }, { weightKg: 25, reps: 2 }]));

  it('рабочий вес не тяжелее грифа — разминка не нужна', () => expect(warmupSets(20)).toEqual([]));
});

describe('platesPerSide', () => {
  it('82,5 кг: 25 + 5 + 1,25 с каждой стороны', () =>
    expect(platesPerSide(82.5)).toEqual({ perSide: [25, 5, 1.25], restKg: 0 }));

  it('пустой гриф — без блинов', () => expect(platesPerSide(20)).toEqual({ perSide: [], restKg: 0 }));

  it('не набирается — показываем остаток', () => expect(platesPerSide(21)).toEqual({ perSide: [], restKg: 1 }));

  it('меньше грифа — null', () => expect(platesPerSide(15)).toBeNull());
});
