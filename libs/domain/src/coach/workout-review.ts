// libs/domain/src/coach/workout-review.ts — @tracker/domain: советы после тренировки, чистая математика без ИИ.
// Те же правила, что считают план: decide() из прогрессии, e1RM из целей. UI переводит tip.kind в текст.
import type { PlanSlot, SetLog } from '../models';
import { decide, setWeights } from '../progression/progression';
import { bestE1rm } from '../goals/weekly-best';

export type ReviewTip =
  /** Новый рекорд по расчётному максимуму */
  | { readonly kind: 'pr'; readonly exercise: string; readonly e1rm: number; readonly prev: number }
  /** Все подходы в верх диапазона → в следующий раз +шаг */
  | { readonly kind: 'add-weight'; readonly exercise: string; readonly nextKg: number }
  /** Упражнение без шага веса (свой вес) → добавить повтор */
  | { readonly kind: 'add-reps'; readonly exercise: string }
  /** Больше половины подходов ниже нижней границы → вес тяжеловат */
  | { readonly kind: 'too-heavy'; readonly exercise: string; readonly weightKg: number; readonly repMin: number }
  /** Объём к прошлому разу по тем же упражнениям, % */
  | { readonly kind: 'volume'; readonly deltaPct: number }
  /** Сколько упражнений не записано */
  | { readonly kind: 'skipped'; readonly count: number }
  /** Неделя разгрузки: прогрессию не трогаем */
  | { readonly kind: 'deload' };

export interface ReviewCard {
  readonly slot: PlanSlot;
  readonly last: SetLog | null;   // прошлый раз (вне разгрузки)
  readonly logged: SetLog | null; // сегодня
}

export interface ReviewInput {
  readonly cards: readonly ReviewCard[];
  /** exerciseId → лучший e1RM до этой тренировки; null/нет — истории нет, рекорд не объявляем */
  readonly bestBefore: Readonly<Record<string, number | null>>;
  readonly isDeload: boolean;
}

export interface WorkoutReview {
  readonly tips: readonly ReviewTip[];
  readonly setsDone: number;
  readonly volumeKg: number;
  readonly prCount: number;
}

const MAX_TIPS = 6;
const PR_EPS = 0.05; // кг: шум округления — не рекорд

/** Поднятый вес: Σ вес подхода × повторы */
export const logVolume = (log: SetLog): number => {
  const w = setWeights(log);
  return log.reps.reduce((sum, r, i) => sum + r * (w[i] ?? 0), 0);
};

const done = (log: SetLog | null): log is SetLog => log !== null && log.reps.some((r) => r > 0);

export function workoutReview(input: ReviewInput): WorkoutReview {
  const logged = input.cards.filter((c): c is ReviewCard & { logged: SetLog } => done(c.logged));
  const setsDone = logged.reduce((n, c) => n + c.logged.reps.filter((r) => r > 0).length, 0);
  const volumeKg = Math.round(logged.reduce((sum, c) => sum + logVolume(c.logged), 0));

  const prs: ReviewTip[] = [];
  const heavy: ReviewTip[] = [];
  const progress: ReviewTip[] = [];

  for (const c of logged) {
    const name = c.slot.name;
    const today = bestE1rm(c.logged);
    const before = input.bestBefore[c.slot.exerciseId] ?? null;
    if (before !== null && before > 0 && today > before + PR_EPS && c.logged.weightKg > 0) {
      prs.push({ kind: 'pr', exercise: name, e1rm: round1(today), prev: round1(before) });
    }
    if (input.isDeload) continue; // в разгрузку не советуем прибавлять

    const reps = c.logged.reps.filter((r) => r > 0);
    const below = reps.filter((r) => r < c.slot.repMin).length;
    if (c.logged.weightKg > 0 && below * 2 > reps.length) {
      heavy.push({ kind: 'too-heavy', exercise: name, weightKg: c.logged.weightKg, repMin: c.slot.repMin });
      continue;
    }
    const d = decide(c.slot, c.logged);
    if (d === 'add' && c.slot.stepKg !== null) {
      progress.push({ kind: 'add-weight', exercise: name, nextKg: round2(c.logged.weightKg + c.slot.stepKg) });
    } else if (d === 'add-reps') {
      progress.push({ kind: 'add-reps', exercise: name });
    }
  }

  const tips: ReviewTip[] = [...prs];
  if (input.isDeload) tips.push({ kind: 'deload' });
  tips.push(...heavy, ...progress);

  // объём — только по упражнениям, у которых есть и прошлый раз, и сегодня: иначе сравнение нечестное
  const pairs = logged.filter((c) => done(c.last));
  const before = pairs.reduce((sum, c) => sum + logVolume(c.last as SetLog), 0);
  const after = pairs.reduce((sum, c) => sum + logVolume(c.logged), 0);
  if (!input.isDeload && before > 0) {
    const deltaPct = Math.round(((after - before) / before) * 100);
    if (Math.abs(deltaPct) >= 5) tips.push({ kind: 'volume', deltaPct });
  }

  const skipped = input.cards.length - logged.length;
  if (skipped > 0) tips.push({ kind: 'skipped', count: skipped });

  return { tips: tips.slice(0, MAX_TIPS), setsDone, volumeKg, prCount: prs.length };
}

const round1 = (n: number) => Math.round(n * 10) / 10;
const round2 = (n: number) => Number(n.toFixed(2));
