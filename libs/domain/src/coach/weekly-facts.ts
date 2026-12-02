// libs/domain/src/coach/weekly-facts.ts — @tracker/domain: цифры недели для отчёта.
// Факты считает код (точно и бесплатно), ИИ получает только их и пишет текст — придумать рекорд он не может.
import type { IsoDate } from '../models';
import type { Macros, NutritionTargets } from '../nutrition/nutrition';
import { bestE1rm } from '../goals/weekly-best';
import { setWeights } from '../progression/progression';
import { weekStart as mondayOf } from '../schedule/week';

const DAY_MS = 86_400_000;
const addDays = (d: IsoDate, n: number): IsoDate => new Date(Date.parse(d) + n * DAY_MS).toISOString().slice(0, 10);
const r0 = (n: number) => Math.round(n);
const r1 = (n: number) => Math.round(n * 10) / 10;

export interface WeeklyLog {
  readonly exerciseId: string;
  readonly exercise: string;
  readonly weightKg: number;
  readonly reps: readonly number[];
  readonly weights?: readonly number[] | null;
}

export interface WeeklyWorkout {
  readonly date: IsoDate;
  readonly isDeload: boolean;
  readonly logs: readonly WeeklyLog[];
}

export interface WeeklyInput {
  readonly weekStart: IsoDate; // понедельник
  readonly goal: string | null;
  /** Тренировок в неделю по программе */
  readonly plannedPerWeek: number;
  /** Тренировки этой недели и раньше (для сравнения и рекордов); будущие отбрасываются */
  readonly workouts: readonly WeeklyWorkout[];
  readonly meals: readonly { readonly date: IsoDate; readonly totals: Macros }[];
  readonly targets: NutritionTargets;
  readonly bodyWeights: readonly { readonly date: IsoDate; readonly weightKg: number }[];
}

export interface WeeklyFacts {
  readonly weekStart: IsoDate;
  readonly weekEnd: IsoDate;
  readonly goal: string | null;
  readonly training: {
    readonly planned: number;
    readonly done: number;
    readonly deload: boolean;
    readonly sets: number;
    readonly volumeKg: number;
    readonly prevVolumeKg: number | null; // прошлая неделя; null — тренировок не было
    readonly prs: readonly { readonly exercise: string; readonly e1rm: number; readonly prev: number }[];
    /** Упражнения недели, где лучший e1RM ниже, чем за 3 прошлые недели — повод посмотреть на сон и нагрузку */
    readonly dropped: readonly string[];
  };
  readonly nutrition: {
    readonly daysLogged: number;
    readonly avgKcal: number | null;
    readonly kcalTarget: number | null;
    readonly avgProtein: number | null;
    readonly proteinTarget: number | null;
    readonly proteinDaysHit: number; // ≥ 90% цели
    readonly kcalDaysOver: number;   // > 110% цели
    readonly kcalDaysUnder: number;  // < 80% цели
  };
  readonly body: {
    readonly weightKg: number | null;     // последний замер на конец недели
    readonly weightChangeKg: number | null; // к последнему замеру до недели
  };
}

const volume = (l: WeeklyLog): number => {
  const w = setWeights(l);
  return l.reps.reduce((s, r, i) => s + r * (w[i] ?? 0), 0);
};

const sets = (l: WeeklyLog): number => l.reps.filter((r) => r > 0).length;

/** Лучший e1RM по упражнениям за набор тренировок */
function bests(list: readonly WeeklyWorkout[]): Map<string, { exercise: string; e1rm: number }> {
  const out = new Map<string, { exercise: string; e1rm: number }>();
  for (const w of list) {
    for (const l of w.logs) {
      if (l.weightKg <= 0) continue; // свой вес — не рекорд по килограммам
      const v = bestE1rm(l);
      const cur = out.get(l.exerciseId);
      if (v > 0 && (!cur || v > cur.e1rm)) out.set(l.exerciseId, { exercise: l.exercise, e1rm: v });
    }
  }
  return out;
}

export function weeklyFacts(input: WeeklyInput): WeeklyFacts {
  const start = mondayOf(input.weekStart);
  const end = addDays(start, 6);
  const prevStart = addDays(start, -7);
  const inRange = (d: IsoDate, from: IsoDate, to: IsoDate) => d >= from && d <= to;

  const week = input.workouts.filter((w) => inRange(w.date, start, end));
  const prev = input.workouts.filter((w) => inRange(w.date, prevStart, addDays(start, -1)));
  const earlier = input.workouts.filter((w) => w.date < start);
  const recent = input.workouts.filter((w) => inRange(w.date, addDays(start, -21), addDays(start, -1)) && !w.isDeload);

  const weekLogs = week.flatMap((w) => w.logs);
  const prevLogs = prev.flatMap((w) => w.logs);

  const weekBest = bests(week);
  const beforeBest = bests(earlier.filter((w) => !w.isDeload));
  const recentBest = bests(recent);

  const prs = [...weekBest]
    .flatMap(([id, b]) => {
      const p = beforeBest.get(id);
      return p && b.e1rm > p.e1rm + 0.05 ? [{ exercise: b.exercise, e1rm: r1(b.e1rm), prev: r1(p.e1rm) }] : [];
    })
    .sort((a, b) => (b.e1rm - b.prev) / b.prev - (a.e1rm - a.prev) / a.prev)
    .slice(0, 5);

  const deload = week.length > 0 && week.every((w) => w.isDeload);
  const dropped = deload
    ? []
    : [...weekBest].flatMap(([id, b]) => {
        const r = recentBest.get(id);
        return r && b.e1rm < r.e1rm * 0.95 ? [b.exercise] : []; // −5% и больше: не шум
      }).slice(0, 3);

  // питание: средние — по дням, где есть записи (незаписанный день ≠ голодный день)
  const byDay = new Map<IsoDate, { kcal: number; protein: number }>();
  for (const m of input.meals) {
    if (!inRange(m.date, start, end)) continue;
    const d = byDay.get(m.date) ?? { kcal: 0, protein: 0 };
    byDay.set(m.date, { kcal: d.kcal + m.totals.kcal, protein: d.protein + m.totals.protein });
  }
  const days = [...byDay.values()];
  const avg = (f: (d: { kcal: number; protein: number }) => number) =>
    days.length ? r0(days.reduce((s, d) => s + f(d), 0) / days.length) : null;
  const { kcal: kcalTarget, protein: proteinTarget } = input.targets;

  const weights = [...input.bodyWeights].sort((a, b) => a.date.localeCompare(b.date));
  const lastIn = weights.filter((w) => w.date <= end).at(-1) ?? null;
  const lastBefore = weights.filter((w) => w.date < start).at(-1) ?? null;
  const changed = lastIn && lastBefore && lastIn.date >= start ? r1(lastIn.weightKg - lastBefore.weightKg) : null;

  return {
    weekStart: start,
    weekEnd: end,
    goal: input.goal,
    training: {
      planned: input.plannedPerWeek,
      done: week.length,
      deload,
      sets: weekLogs.reduce((n, l) => n + sets(l), 0),
      volumeKg: r0(weekLogs.reduce((s, l) => s + volume(l), 0)),
      prevVolumeKg: prev.length ? r0(prevLogs.reduce((s, l) => s + volume(l), 0)) : null,
      prs,
      dropped,
    },
    nutrition: {
      daysLogged: days.length,
      avgKcal: avg((d) => d.kcal),
      kcalTarget,
      avgProtein: avg((d) => d.protein),
      proteinTarget,
      proteinDaysHit: proteinTarget ? days.filter((d) => d.protein >= proteinTarget * 0.9).length : 0,
      kcalDaysOver: kcalTarget ? days.filter((d) => d.kcal > kcalTarget * 1.1).length : 0,
      kcalDaysUnder: kcalTarget ? days.filter((d) => d.kcal < kcalTarget * 0.8).length : 0,
    },
    body: { weightKg: lastIn?.weightKg ?? null, weightChangeKg: changed },
  };
}

/**
 * Какую неделю показывать в отчёте на дату today: в воскресенье с 18:00 — текущую (неделя почти прожита),
 * иначе — прошлую, уже законченную.
 */
export function reportWeek(today: IsoDate, hour: number): IsoDate {
  const monday = mondayOf(today);
  const isSundayEvening = addDays(monday, 6) === today && hour >= 18;
  return isSundayEvening ? monday : addDays(monday, -7);
}
