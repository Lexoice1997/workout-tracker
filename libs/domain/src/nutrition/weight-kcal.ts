// libs/domain/src/nutrition/weight-kcal.ts — @tracker/domain: вес и калории по неделям — работает ли норма.
import type { IsoDate } from '../models';
import { weekStart } from '../schedule/week';

const DAY_MS = 86_400_000;
const toIso = (ms: number): IsoDate => new Date(ms).toISOString().slice(0, 10);
const r1 = (n: number) => Math.round(n * 10) / 10;

export interface DatedWeight {
  readonly date: IsoDate;
  readonly weightKg: number;
}

/** Приём пищи или итог дня — суммируем по дате */
export interface DatedKcal {
  readonly date: IsoDate;
  readonly kcal: number;
}

export interface WeightKcalWeek {
  readonly start: IsoDate;          // понедельник
  readonly weightKg: number | null; // средний вес по замерам недели
  readonly kcal: number | null;     // средние ккал за день — только по дням, где еда записана
  readonly days: number;            // сколько дней с едой
}

export interface WeightKcalTrend {
  readonly weeks: readonly WeightKcalWeek[];
  /** Вес последней недели с замером минус первой; null — замеров меньше чем в двух неделях */
  readonly weightDelta: number | null;
  /** Средние ккал за день по всем дням с едой в периоде */
  readonly avgKcal: number | null;
}

/**
 * Последние `weeks` недель, включая текущую. Средние — чтобы дневные скачки веса (вода, соль) не мешали.
 * Дни без записей еды не считаем нулём: забыл записать ≠ голодал.
 */
export function weightKcalTrend(
  weights: readonly DatedWeight[],
  meals: readonly DatedKcal[],
  today: IsoDate,
  weeks = 12,
): WeightKcalTrend {
  const first = toIso(Date.parse(weekStart(today)) - (weeks - 1) * 7 * DAY_MS);
  const starts = Array.from({ length: weeks }, (_, i) => toIso(Date.parse(first) + i * 7 * DAY_MS));

  const kcalByDay = new Map<IsoDate, number>();
  for (const m of meals) {
    if (m.date < first || m.date > today || !(m.kcal >= 0)) continue;
    kcalByDay.set(m.date, (kcalByDay.get(m.date) ?? 0) + m.kcal);
  }
  const weightsByWeek = new Map<IsoDate, number[]>();
  for (const w of weights) {
    if (w.date < first || w.date > today || !(w.weightKg > 0)) continue;
    const key = weekStart(w.date);
    weightsByWeek.set(key, [...(weightsByWeek.get(key) ?? []), w.weightKg]);
  }
  const daysByWeek = new Map<IsoDate, number[]>();
  for (const [date, kcal] of kcalByDay) {
    const key = weekStart(date);
    daysByWeek.set(key, [...(daysByWeek.get(key) ?? []), kcal]);
  }

  const avg = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const out = starts.map((start): WeightKcalWeek => {
    const ws = weightsByWeek.get(start) ?? [];
    const ks = daysByWeek.get(start) ?? [];
    return {
      start,
      weightKg: ws.length ? r1(avg(ws)) : null,
      kcal: ks.length ? Math.round(avg(ks)) : null,
      days: ks.length,
    };
  });

  const withWeight = out.filter((w) => w.weightKg !== null);
  const allDays = [...kcalByDay.values()];
  return {
    weeks: out,
    weightDelta: withWeight.length >= 2 ? r1((withWeight.at(-1)?.weightKg ?? 0) - (withWeight[0]?.weightKg ?? 0)) : null,
    avgKcal: allDays.length ? Math.round(avg(allDays)) : null,
  };
}
