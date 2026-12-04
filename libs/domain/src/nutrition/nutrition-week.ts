// libs/domain/src/nutrition/nutrition-week.ts — @tracker/domain: питание за 7 дней до выбранной даты.
// Один день мало что говорит (вчера праздник, сегодня пост) — смотрим на неделю: средние, попадание в норму, доли БЖУ.
// Пороги — те же, что в календаре и недельном отчёте: ккал ±10 %, белок ≥ 90 % цели.
import { addDays } from '../date/iso-date';
import type { IsoDate } from '../models';
import { kcalStatus } from '../schedule/month-calendar';
import type { Macros, NutritionTargets } from './nutrition';

export const PROTEIN_HIT = 0.9;

/** КБЖУ одного приёма пищи с датой — сырьё для недели (без items: их для итогов не нужно) */
export interface DatedMacros extends Macros {
  readonly date: IsoDate;
}

export interface NutritionWeekDay {
  readonly date: IsoDate;
  readonly kcal: number;
  readonly protein: number;
  readonly logged: boolean;
  /** Ещё идёт (сегодня): показываем, но в средние и счётчики не берём — день не закончен */
  readonly open: boolean;
  /** null — нормы нет или день пустой/открытый */
  readonly kcalOk: boolean | null;
  readonly proteinOk: boolean | null;
}

/** Доли калорий из белка, жиров и углеводов, % (в сумме 100) */
export interface MacroSplit {
  readonly protein: number;
  readonly fat: number;
  readonly carbs: number;
}

export interface NutritionWeek {
  readonly days: readonly NutritionWeekDay[]; // 7 штук, по возрастанию даты, последний — `end`
  /** Закрытые дни с записями: по ним средние и счётчики */
  readonly countedDays: number;
  readonly avgKcal: number | null;
  readonly avgProtein: number | null;
  readonly kcalOkDays: number | null;    // null — нет нормы ккал
  readonly proteinOkDays: number | null; // null — нет нормы белка
  readonly split: MacroSplit | null;
}

/** Доли БЖУ по калориям (4/9/4). Округление «до 100»: остаток отдаём самой крупной доле */
export function macroSplit(m: Omit<Macros, 'kcal'>): MacroSplit | null {
  const p = m.protein * 4, f = m.fat * 9, c = m.carbs * 4;
  const total = p + f + c;
  if (total <= 0) return null;
  const raw = [p, f, c].map((x) => (x / total) * 100);
  const round = raw.map(Math.round) as [number, number, number];
  const diff = 100 - (round[0] + round[1] + round[2]);
  const biggest = raw.indexOf(Math.max(...raw));
  round[biggest] = (round[biggest] ?? 0) + diff;
  return { protein: round[0], fat: round[1], carbs: round[2] };
}

/**
 * 7 дней, заканчивая `end` (обычно выбранная на экране дата). `today` — чтобы не считать незаконченный день:
 * в 10 утра «съедено 400 ккал» испортило бы среднее и попадание в норму.
 */
export function nutritionWeek(
  meals: readonly DatedMacros[],
  end: IsoDate,
  today: IsoDate,
  targets: NutritionTargets,
): NutritionWeek {
  const start = addDays(end, -6);
  const byDay = new Map<IsoDate, Macros>();
  for (const m of meals) {
    if (m.date < start || m.date > end) continue;
    const d = byDay.get(m.date) ?? { kcal: 0, protein: 0, fat: 0, carbs: 0 };
    byDay.set(m.date, { kcal: d.kcal + m.kcal, protein: d.protein + m.protein, fat: d.fat + m.fat, carbs: d.carbs + m.carbs });
  }

  const days = Array.from({ length: 7 }, (_, i): NutritionWeekDay => {
    const date = addDays(start, i);
    const m = byDay.get(date);
    const logged = m !== undefined && m.kcal > 0;
    const open = date >= today;
    const closed = logged && !open;
    const kcal = closed ? kcalStatus(m.kcal, targets.kcal) : null;
    return {
      date,
      kcal: Math.round(m?.kcal ?? 0),
      protein: Math.round(m?.protein ?? 0),
      logged,
      open,
      kcalOk: kcal === null ? null : kcal === 'ok',
      proteinOk: closed && targets.protein ? m.protein >= targets.protein * PROTEIN_HIT : null,
    };
  });

  const counted = days.filter((d) => d.logged && !d.open);
  const sums = counted.reduce(
    (a, d) => {
      const m = byDay.get(d.date) ?? a;
      return { kcal: a.kcal + m.kcal, protein: a.protein + m.protein, fat: a.fat + m.fat, carbs: a.carbs + m.carbs };
    },
    { kcal: 0, protein: 0, fat: 0, carbs: 0 },
  );
  const n = counted.length;
  return {
    days,
    countedDays: n,
    avgKcal: n ? Math.round(sums.kcal / n) : null,
    avgProtein: n ? Math.round(sums.protein / n) : null,
    kcalOkDays: targets.kcal ? counted.filter((d) => d.kcalOk).length : null,
    proteinOkDays: targets.protein ? counted.filter((d) => d.proteinOk).length : null,
    split: macroSplit(sums),
  };
}
