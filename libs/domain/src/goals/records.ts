// libs/domain/src/goals/records.ts — @tracker/domain: личные рекорды по каждому упражнению.
import type { IsoDate } from '../models';
import { setWeights } from '../progression/progression';
import { e1rm } from './goal-forecast';

export interface RecordLog {
  readonly date: IsoDate;
  readonly exerciseId: string;
  readonly exercise: string;
  readonly weightKg: number;
  readonly reps: readonly number[];
  readonly weights?: readonly number[] | null;
}

export interface SetRecord {
  readonly kg: number;
  readonly reps: number;
  readonly date: IsoDate;
}

export interface ExerciseRecords {
  readonly exerciseId: string;
  readonly exercise: string;
  /** Лучший расчётный максимум и подход, на котором он поставлен; null — упражнение без веса */
  readonly bestE1rm: (SetRecord & { readonly e1rm: number }) | null;
  /** Самый тяжёлый подход (при равном весе — с большим числом повторов) */
  readonly heaviest: SetRecord | null;
  /** Больше всего повторов в одном подходе — главный рекорд для упражнений со своим весом */
  readonly mostReps: SetRecord;
  /** Самый большой объём за одну тренировку, кг */
  readonly bestVolume: { readonly kg: number; readonly date: IsoDate } | null;
  readonly sessions: number;
  readonly lastDate: IsoDate;
}

const r1 = (n: number) => Math.round(n * 10) / 10;

/** Рекорды по упражнениям: сначала с весом по убыванию e1RM, потом со своим весом по повторам */
export function personalRecords(logs: readonly RecordLog[]): ExerciseRecords[] {
  const by = new Map<string, RecordLog[]>();
  for (const l of logs) {
    if (!l.reps.some((r) => r > 0)) continue;
    const list = by.get(l.exerciseId);
    if (list) list.push(l);
    else by.set(l.exerciseId, [l]);
  }

  const out: ExerciseRecords[] = [];
  for (const [exerciseId, list] of by) {
    let best: ExerciseRecords['bestE1rm'] = null;
    let heaviest: SetRecord | null = null;
    let mostReps: SetRecord | null = null;
    let bestVolume: ExerciseRecords['bestVolume'] = null;
    const volumeByDate = new Map<IsoDate, number>();

    for (const l of list) {
      const weights = setWeights(l);
      l.reps.forEach((reps, i) => {
        if (reps <= 0) return;
        const kg = weights[i] ?? 0;
        const set = { kg, reps, date: l.date };
        if (!mostReps || reps > mostReps.reps || (reps === mostReps.reps && l.date > mostReps.date)) mostReps = set;
        if (kg <= 0) return; // свой вес: ни e1RM, ни «тяжелейший»
        const e = e1rm(kg, reps);
        if (!best || e > best.e1rm) best = { ...set, e1rm: r1(e) };
        if (!heaviest || kg > heaviest.kg || (kg === heaviest.kg && reps > heaviest.reps)) heaviest = set;
        volumeByDate.set(l.date, (volumeByDate.get(l.date) ?? 0) + kg * reps);
      });
    }
    for (const [date, kg] of volumeByDate) {
      if (!bestVolume || kg > bestVolume.kg) bestVolume = { kg: Math.round(kg), date };
    }
    const dates = new Set(list.map((l) => l.date));
    out.push({
      exerciseId,
      exercise: list[0].exercise,
      bestE1rm: best,
      heaviest,
      mostReps: mostReps as unknown as SetRecord, // в списке есть хотя бы один подход с повторами
      bestVolume,
      sessions: dates.size,
      lastDate: [...dates].sort().at(-1) as IsoDate,
    });
  }

  return out.sort((a, b) => {
    if (a.bestE1rm && b.bestE1rm) return b.bestE1rm.e1rm - a.bestE1rm.e1rm;
    if (a.bestE1rm) return -1;
    if (b.bestE1rm) return 1;
    return b.mostReps.reps - a.mostReps.reps;
  });
}
