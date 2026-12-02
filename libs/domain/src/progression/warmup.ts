// libs/domain/src/progression/warmup.ts — @tracker/domain: разминочные подходы и раскладка блинов по сторонам штанги.

export const BAR_KG = 20;
/** Стандартный набор блинов в зале, кг — по убыванию */
export const PLATES_KG: readonly number[] = [25, 20, 15, 10, 5, 2.5, 1.25];

export interface WarmupSet {
  readonly weightKg: number;
  readonly reps: number;
}

/**
 * Разминка к рабочему весу: пустой гриф × 10, затем ~50% × 5, ~70% × 3, ~85% × 2.
 * Веса округляем вниз до шага пары самых маленьких блинов (2,5 кг), повторы одного веса и всё, что
 * не легче рабочего, выкидываем. Рабочий вес ≤ гриф — разминка не нужна.
 */
export function warmupSets(workKg: number, barKg = BAR_KG, stepKg = 2.5): WarmupSet[] {
  if (!(workKg > barKg)) return [];
  const steps: readonly [number, number][] = [[0.5, 5], [0.7, 3], [0.85, 2]];
  const sets: WarmupSet[] = [{ weightKg: barKg, reps: 10 }];
  for (const [share, reps] of steps) {
    const kg = Math.floor((workKg * share) / stepKg + 1e-9) * stepKg;
    const last = sets[sets.length - 1].weightKg;
    if (kg > last && kg < workKg) sets.push({ weightKg: Number(kg.toFixed(2)), reps });
  }
  return sets;
}

export interface PlateLoad {
  /** Блины на одну сторону, от тяжёлого к лёгкому */
  readonly perSide: readonly number[];
  /** Сколько не удалось набрать имеющимися блинами (на всю штангу), 0 — точно */
  readonly restKg: number;
}

/** Что повесить на каждую сторону, чтобы вышел totalKg. Меньше грифа — null */
export function platesPerSide(totalKg: number, barKg = BAR_KG, plates: readonly number[] = PLATES_KG): PlateLoad | null {
  if (!(totalKg >= barKg)) return null;
  let side = (totalKg - barKg) / 2;
  const perSide: number[] = [];
  for (const p of plates) {
    while (side + 1e-9 >= p) {
      perSide.push(p);
      side -= p;
    }
  }
  return { perSide, restKg: Number((side * 2).toFixed(2)) };
}
