// libs/domain/src/progression/rest.spec.ts — vitest
import { describe, expect, it } from 'vitest';
import { restAdvice } from './rest';

const slot = (p: Partial<Parameters<typeof restAdvice>[0]> = {}) =>
  ({ repMin: 8, repMax: 12, isMain: false, equipment: 'machine' as const, ...p });

describe('restAdvice', () => {
  it('главное на 6 и меньше повторов — сила, 3 мин', () =>
    expect(restAdvice(slot({ isMain: true, equipment: 'barbell', repMin: 4, repMax: 6 }))).toEqual({ kind: 'strength', sec: 180 }));

  it('главное в среднем диапазоне — база, 2 мин', () =>
    expect(restAdvice(slot({ isMain: true, repMin: 8, repMax: 10 }))).toEqual({ kind: 'compound', sec: 120 }));

  it('штанга без пометки «главное» — тоже база', () =>
    expect(restAdvice(slot({ equipment: 'barbell' })).kind).toBe('compound'));

  it('гантели и свой вес — вспомогательное, 90 с', () => {
    expect(restAdvice(slot({ equipment: 'dumbbell' }))).toEqual({ kind: 'accessory', sec: 90 });
    expect(restAdvice(slot({ equipment: 'bodyweight' })).kind).toBe('accessory');
  });

  it('тренажёр, блок и неизвестный снаряд — изоляция, 60 с', () => {
    expect(restAdvice(slot({ equipment: 'cable' }))).toEqual({ kind: 'isolation', sec: 60 });
    expect(restAdvice(slot({ equipment: null })).kind).toBe('isolation');
  });

  it('от 15 повторов — короткий отдых, даже у главного', () =>
    expect(restAdvice(slot({ isMain: true, equipment: 'barbell', repMin: 15, repMax: 20 }))).toEqual({ kind: 'endurance', sec: 60 }));
});
