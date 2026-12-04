// libs/domain/src/nutrition/nutrition-week.spec.ts — vitest: питание за 7 дней
import { describe, expect, it } from 'vitest';
import { macroSplit, nutritionWeek, type DatedMacros } from './nutrition-week';

const meal = (date: string, kcal: number, protein = 0, fat = 0, carbs = 0): DatedMacros => ({ date, kcal, protein, fat, carbs });
const TARGETS = { kcal: 2000, protein: 150 };

describe('nutritionWeek', () => {
  it('7 дней по возрастанию, последний — end', () => {
    const w = nutritionWeek([], '2026-12-04', '2026-12-04', TARGETS);
    expect(w.days.map((d) => d.date)).toEqual([
      '2026-11-28', '2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04',
    ]);
  });

  it('складывает приёмы пищи одного дня', () => {
    const w = nutritionWeek([meal('2026-12-03', 700, 50), meal('2026-12-03', 600, 40)], '2026-12-04', '2026-12-04', TARGETS);
    expect(w.days[5]).toMatchObject({ kcal: 1300, protein: 90, logged: true });
  });

  it('еда вне окна не учитывается', () => {
    const w = nutritionWeek([meal('2026-11-27', 3000), meal('2026-12-05', 3000)], '2026-12-04', '2026-12-04', TARGETS);
    expect(w.countedDays).toBe(0);
    expect(w.avgKcal).toBeNull();
  });

  it('сегодняшний день показывается, но в средние не идёт', () => {
    const w = nutritionWeek([meal('2026-12-03', 2000, 150), meal('2026-12-04', 400, 20)], '2026-12-04', '2026-12-04', TARGETS);
    expect(w.days[6]).toMatchObject({ kcal: 400, open: true, kcalOk: null, proteinOk: null });
    expect(w.countedDays).toBe(1);
    expect(w.avgKcal).toBe(2000);
  });

  it('прошлая неделя целиком закрыта: средние по дням с записями, пустые не тянут вниз', () => {
    const w = nutritionWeek([meal('2026-11-25', 1800, 120), meal('2026-11-26', 2200, 160)], '2026-11-27', '2026-12-04', TARGETS);
    expect(w.countedDays).toBe(2);
    expect(w.avgKcal).toBe(2000);
    expect(w.avgProtein).toBe(140);
  });

  it('ккал в норме — ±10 %, белок — от 90 % цели', () => {
    const w = nutritionWeek(
      [meal('2026-12-01', 2150, 135), meal('2026-12-02', 2300, 134), meal('2026-12-03', 1700, 200)],
      '2026-12-04', '2026-12-04', TARGETS,
    );
    expect(w.days.slice(3, 6).map((d) => [d.kcalOk, d.proteinOk])).toEqual([[true, true], [false, false], [false, true]]);
    expect(w.kcalOkDays).toBe(1);
    expect(w.proteinOkDays).toBe(2);
  });

  it('без нормы — счётчики null, средние считаются', () => {
    const w = nutritionWeek([meal('2026-12-03', 1900, 100)], '2026-12-04', '2026-12-04', { kcal: null, protein: null });
    expect(w.kcalOkDays).toBeNull();
    expect(w.proteinOkDays).toBeNull();
    expect(w.days[5]?.kcalOk).toBeNull();
    expect(w.avgKcal).toBe(1900);
  });
});

describe('macroSplit', () => {
  it('доли по калориям 4/9/4', () => expect(macroSplit({ protein: 100, fat: 44.4, carbs: 200 })).toEqual({ protein: 25, fat: 25, carbs: 50 }));
  it('в сумме ровно 100', () => {
    const s = macroSplit({ protein: 33, fat: 11, carbs: 47 });
    expect(s && s.protein + s.fat + s.carbs).toBe(100);
  });
  it('без еды — null', () => expect(macroSplit({ protein: 0, fat: 0, carbs: 0 })).toBeNull());
});
