// apps/web/src/pages/exercise/model/exercise.store.ts — экран упражнения: карточка, история, график, рекорды. @ngrx/signals 22, RxJS 7
import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { rxMethod } from '@ngrx/signals/rxjs-interop';
import {
  exerciseSeries, isBodyweightHistory, personalRecords,
  type DatedLog, type ExerciseRecords, type IsoDate, type SeriesMetric,
} from '@tracker/domain';
import { ExerciseRepository, type ExerciseDetail, type ExerciseSession } from '@web/entities/exercise';
import { lang } from '@web/shared/i18n';
import { addMonths } from '@web/shared/lib/iso-date';
import { todayLocal } from '@web/shared/lib/local-date';
import { catchError, EMPTY, from, pipe, switchMap, tap } from 'rxjs';
import { loadTechnique, type Technique } from '../lib/technique';

export type ExerciseTab = 'summary' | 'history' | 'howTo';
export type Period = 'm3' | 'm6' | 'y1' | 'all';

const PERIOD_MONTHS: Readonly<Record<Exclude<Period, 'all'>, number>> = { m3: 3, m6: 6, y1: 12 };
const WEIGHT_METRICS: readonly SeriesMetric[] = ['heaviest', 'e1rm', 'bestSet', 'volume'];
const BODYWEIGHT_METRICS: readonly SeriesMetric[] = ['reps'];

interface ExerciseState {
  readonly status: 'loading' | 'ready' | 'not-found' | 'error';
  readonly error: string | null;
  readonly detail: ExerciseDetail | null;
  readonly sessions: readonly ExerciseSession[];
  /** undefined — ещё грузится; null — текста нет (своё упражнение) */
  readonly technique: Technique | null | undefined;
  readonly tab: ExerciseTab;
  readonly metric: SeriesMetric | null; // null — по умолчанию для типа упражнения
  readonly period: Period;
}

const message = (e: unknown): string => (e instanceof Error ? e.message : String(e));

export const ExerciseStore = signalStore(
  withState<ExerciseState>({
    status: 'loading', error: null, detail: null, sessions: [], technique: undefined, tab: 'summary', metric: null, period: 'm3',
  }),
  withComputed(({ sessions, metric, period }) => {
    /** Разгрузка занижает веса — в график и рекорды не идёт (в истории показываем) */
    const logs = computed<DatedLog[]>(() =>
      sessions().flatMap((s) => (s.isDeload ? [] : s.logs.map((l) => ({ date: s.date, weightKg: l.weightKg, reps: l.reps, weights: l.weights })))),
    );
    const bodyweight = computed(() => logs().length > 0 && isBodyweightHistory(logs()));
    const metrics = computed(() => (bodyweight() ? BODYWEIGHT_METRICS : WEIGHT_METRICS));
    const activeMetric = computed<SeriesMetric>(() => {
      const m = metric();
      return m && metrics().includes(m) ? m : (metrics()[0] as SeriesMetric);
    });
    const from_ = computed<IsoDate | undefined>(() => {
      const p = period();
      return p === 'all' ? undefined : addMonths(todayLocal(), -PERIOD_MONTHS[p]);
    });
    const records = computed<ExerciseRecords | null>(() => {
      const list = sessions().flatMap((s) => (s.isDeload ? [] : s.logs.map((l) => ({ ...l, date: s.date, exercise: '' }))));
      return personalRecords(list)[0] ?? null;
    });
    return {
      bodyweight,
      metrics,
      activeMetric,
      series: computed(() => exerciseSeries(logs(), activeMetric(), from_())),
      records,
      /** Даты тренировок с рекордом — метка в истории */
      recordDates: computed(() => {
        const r = records();
        if (!r) return new Set<IsoDate>();
        const dates = bodyweight() ? [r.mostReps.date] : [r.bestE1rm?.date, r.heaviest?.date, r.bestVolume?.date];
        return new Set(dates.filter((d): d is IsoDate => Boolean(d)));
      }),
    };
  }),
  withMethods((store, repo = inject(ExerciseRepository)) => ({
    load: rxMethod<string>(
      pipe(
        tap(() => patchState(store, { status: 'loading', error: null, technique: undefined, tab: 'summary', metric: null })),
        // switchMap: перешли на другое упражнение — ответ по прошлому отбрасываем
        switchMap((id) =>
          from(Promise.all([repo.detail(id), repo.sessions(id)])).pipe(
            tap(([detail, sessions]) => {
              patchState(store, detail ? { status: 'ready', detail, sessions } : { status: 'not-found', detail: null, sessions: [] });
              const slug = detail?.mediaSlug;
              if (!slug) return patchState(store, { technique: null });
              // текст техники — украшение: не загрузился словарь — вкладка покажет только видео
              loadTechnique(lang).then(
                (book) => patchState(store, { technique: book[slug] ?? null }),
                () => patchState(store, { technique: null }),
              );
            }),
            catchError((e: unknown) => { // внутри switchMap: ошибка одного упражнения не убивает поток
              patchState(store, { status: 'error', error: message(e) });
              return EMPTY;
            }),
          ),
        ),
      ),
    ),
    setTab(tab: ExerciseTab): void {
      patchState(store, { tab });
    },
    setMetric(metric: SeriesMetric): void {
      patchState(store, { metric });
    },
    setPeriod(period: Period): void {
      patchState(store, { period });
    },
  })),
);
