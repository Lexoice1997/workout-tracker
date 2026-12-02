// libs/domain/src/nutrition/targets.spec.ts — vitest
import { describe, expect, it } from 'vitest';
import { bmr, calcTargets, isValidBody, type BodyProfile } from './targets';

const man: BodyProfile = { sex: 'male', age: 30, heightCm: 180, weightKg: 80, activity: 'moderate', goal: 'fit' };

describe('bmr', () => {
  it('мужчина 30 лет, 180 см, 80 кг → 1780', () => expect(bmr(man)).toBe(1780)); // 800 + 1125 − 150 + 5
  it('женщина на 166 ккал ниже при тех же данных', () => expect(bmr({ ...man, sex: 'female' })).toBe(1614));
});

describe('calcTargets', () => {
  it('форма: норма = расход, белок 1,6 г/кг', () =>
    expect(calcTargets(man)).toEqual({ bmr: 1780, tdee: 2759, kcal: 2750, protein: 130, kcalDelta: -9 }));

  it('сушка: −15% и белок 2,2 г/кг', () => {
    const r = calcTargets({ ...man, goal: 'lean' });
    expect(r.kcal).toBe(2350); // 2759 × 0,85 = 2345 → 2350
    expect(r.protein).toBe(175); // 176 → 175
  });

  it('набор: +10%', () => expect(calcTargets({ ...man, goal: 'muscle' }).kcal).toBe(3050)); // 3035 → 3050

  it('сушка не уводит ниже обмена в покое', () => {
    const r = calcTargets({ ...man, activity: 'low', goal: 'lean', weightKg: 50, heightCm: 150, sex: 'female', age: 60 });
    expect(r.kcal).toBeGreaterThanOrEqual(r.bmr - 25); // округление до 50
  });
});

describe('isValidBody', () => {
  it('обычные данные — ок', () => expect(isValidBody(man)).toBe(true));
  it('рост 18 (опечатка) — нет', () => expect(isValidBody({ ...man, heightCm: 18 })).toBe(false));
  it('NaN — нет', () => expect(isValidBody({ ...man, weightKg: Number.NaN })).toBe(false));
});
