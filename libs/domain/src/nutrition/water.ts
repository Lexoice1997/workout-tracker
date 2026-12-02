// libs/domain/src/nutrition/water.ts — @tracker/domain: вода за день и цель.

/** Шаг кнопок и округления цели, мл */
export const GLASS_ML = 250;
/** Без веса и без своей цели — 2 литра: середина разумного для взрослого */
export const DEFAULT_WATER_ML = 2000;
const ML_PER_KG = 33; // 30–35 мл на кг — обычная рекомендация, берём середину
const MIN_ML = 1500;
const MAX_ML = 4000;

/** Цель на день: своя (из профиля) важнее, иначе от веса, иначе 2 л. Округляем до стакана */
export function waterTarget(customMl: number | null, weightKg: number | null): number {
  if (customMl !== null && customMl > 0) return customMl;
  if (weightKg === null || !(weightKg > 0)) return DEFAULT_WATER_ML;
  const ml = Math.round((weightKg * ML_PER_KG) / GLASS_ML) * GLASS_ML;
  return Math.min(MAX_ML, Math.max(MIN_ML, ml));
}

export interface WaterDay {
  readonly ml: number;
  readonly targetMl: number;
  readonly ratio: number;   // 0…∞ для полосы
  readonly leftMl: number;  // сколько осталось до цели, не меньше 0
}

export function waterDay(logsMl: readonly number[], targetMl: number): WaterDay {
  const ml = logsMl.reduce((s, x) => s + x, 0);
  return { ml, targetMl, ratio: targetMl > 0 ? ml / targetMl : 0, leftMl: Math.max(0, targetMl - ml) };
}
