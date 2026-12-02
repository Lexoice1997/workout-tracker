// libs/domain/src/nutrition/water.spec.ts — vitest
import { describe, expect, it } from 'vitest';
import { waterDay, waterTarget } from './water';

describe('waterTarget', () => {
  it('своя цель важнее веса', () => expect(waterTarget(3000, 80)).toBe(3000));
  it('80 кг → 2,75 л (2640 мл округлено до стакана)', () => expect(waterTarget(null, 80)).toBe(2750));
  it('без веса — 2 л', () => expect(waterTarget(null, null)).toBe(2000));
  it('не меньше 1,5 л и не больше 4 л', () => {
    expect(waterTarget(null, 35)).toBe(1500);
    expect(waterTarget(null, 160)).toBe(4000);
  });
});

describe('waterDay', () => {
  it('сумма, доля и остаток', () =>
    expect(waterDay([250, 500, 250], 2000)).toEqual({ ml: 1000, targetMl: 2000, ratio: 0.5, leftMl: 1000 }));
  it('перевыполнил — остаток 0', () => expect(waterDay([1500, 1000], 2000).leftMl).toBe(0));
});
