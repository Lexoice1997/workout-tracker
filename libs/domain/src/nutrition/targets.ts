// libs/domain/src/nutrition/targets.ts — @tracker/domain: норма калорий и белка по формуле Миффлина — Сан Жеора.
// BMR × активность = расход за день (TDEE), дальше поправка под цель. Белок — граммы на кг веса под цель.

export type Sex = 'male' | 'female';
export type Activity = 'low' | 'light' | 'moderate' | 'high';
export type FitnessGoal = 'muscle' | 'strength' | 'lean' | 'fit';

export interface BodyProfile {
  readonly sex: Sex;
  readonly age: number;      // полных лет
  readonly heightCm: number;
  readonly weightKg: number;
  readonly activity: Activity;
  readonly goal: FitnessGoal;
}

export interface TargetsResult {
  readonly bmr: number;       // обмен в покое
  readonly tdee: number;      // расход за день с активностью
  readonly kcal: number;      // норма под цель, округлена до 50
  readonly protein: number;   // г в день, округлено до 5
  readonly kcalDelta: number; // kcal − tdee: минус — дефицит, плюс — профицит
}

/** Множитель активности: тренировки 3–5 раз в неделю + быт. Работа в зале уже учтена тут */
export const ACTIVITY_FACTOR: Readonly<Record<Activity, number>> = {
  low: 1.2,       // сидячая работа, почти без шагов
  light: 1.375,   // 1–3 тренировки, немного ходьбы
  moderate: 1.55, // 3–5 тренировок, 7–10 тыс. шагов
  high: 1.725,    // тяжёлый физический труд или 6–7 тренировок
};

/** Поправка калорий под цель, доля от TDEE */
const GOAL_FACTOR: Readonly<Record<FitnessGoal, number>> = {
  lean: -0.15,    // сушка: −15% — около −0,5 кг в неделю без потери силы
  muscle: 0.1,    // набор: +10% — чистый набор без лишнего жира
  strength: 0.05, // сила: небольшой профицит для восстановления
  fit: 0,         // форма: держим вес
};

/** Белок, г на кг веса: на сушке выше — чтобы не терять мышцы */
const PROTEIN_PER_KG: Readonly<Record<FitnessGoal, number>> = {
  lean: 2.2,
  muscle: 2.0,
  strength: 1.8,
  fit: 1.6,
};

/** Разумные границы ввода: за ними формула врёт или это опечатка */
export const BODY_LIMITS = {
  age: { min: 14, max: 90 },
  heightCm: { min: 130, max: 230 },
  weightKg: { min: 35, max: 250 },
} as const;

const roundTo = (n: number, step: number) => Math.round(n / step) * step;
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

export function isValidBody(p: Pick<BodyProfile, 'age' | 'heightCm' | 'weightKg'>): boolean {
  const ok = (v: number, l: { min: number; max: number }) => Number.isFinite(v) && v >= l.min && v <= l.max;
  return ok(p.age, BODY_LIMITS.age) && ok(p.heightCm, BODY_LIMITS.heightCm) && ok(p.weightKg, BODY_LIMITS.weightKg);
}

/** Миффлин — Сан Жеор: 10·вес + 6,25·рост − 5·возраст + (5 у мужчин, −161 у женщин) */
export function bmr(p: Pick<BodyProfile, 'sex' | 'age' | 'heightCm' | 'weightKg'>): number {
  return 10 * p.weightKg + 6.25 * p.heightCm - 5 * p.age + (p.sex === 'male' ? 5 : -161);
}

export function calcTargets(p: BodyProfile): TargetsResult {
  const base = bmr(p);
  const tdee = base * ACTIVITY_FACTOR[p.activity];
  // не ниже BMR даже на сушке: ниже — уже голодание, и в границах колонки profiles.kcal_target (800–8000)
  const kcal = clamp(roundTo(Math.max(tdee * (1 + GOAL_FACTOR[p.goal]), base), 50), 800, 8000);
  const protein = clamp(roundTo(p.weightKg * PROTEIN_PER_KG[p.goal], 5), 20, 500);
  return { bmr: Math.round(base), tdee: Math.round(tdee), kcal, protein, kcalDelta: Math.round(kcal - tdee) };
}

/** Полных лет на дату (для года рождения считаем, что день рождения уже был — погрешность ≤ 1 год) */
export const ageFromBirthYear = (birthYear: number, todayYear: number): number => todayYear - birthYear;
