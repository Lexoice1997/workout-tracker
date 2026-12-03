// apps/web/src/pages/history/model/calendar.store.ts — календарь месяца: тренировки, ккал, вода, вес. @ngrx/signals 22, RxJS 7
import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withHooks, withMethods, withState } from '@ngrx/signals';
import { rxMethod } from '@ngrx/signals/rxjs-interop';
import {
  calendarMonth, logVolume, monthFirst, monthLast, monthOf, shiftMonth, trainingStreak, waterTarget,
  type DatedKcal, type IsoDate,
} from '@tracker/domain';
import { BodyMetricRepository, type BodyMetric } from '@web/entities/body-metric';
import { MealRepository } from '@web/entities/meal';
import { WaterRepository, type WaterLog, type WaterSettings } from '@web/entities/water';
import { WorkoutRepository, type HistoryEntry } from '@web/entities/workout';
import { addDays } from '@web/shared/lib/iso-date';
import { todayLocal } from '@web/shared/lib/local-date';
import { catchError, EMPTY, from, pipe, switchMap, tap } from 'rxjs';

interface CalendarState {
  readonly today: IsoDate;
  readonly month: string; // 'YYYY-MM'
  readonly status: 'loading' | 'ready' | 'error';
  readonly error: string | null;
  readonly entries: readonly HistoryEntry[];
  readonly meals: readonly DatedKcal[];
  readonly water: readonly WaterLog[];
  // один раз за экран: не зависят от месяца
  readonly kcalTarget: number | null;
  readonly waterSettings: WaterSettings;
  readonly weights: readonly BodyMetric[];
  readonly streakDates: readonly IsoDate[] | null;
  readonly perWeek: number;
  readonly selected: IsoDate | null; // день в шторке
}

export interface DayWorkout {
  readonly entry: HistoryEntry;
  readonly sets: number;
  readonly volumeKg: number;
}

const message = (e: unknown): string => (e instanceof Error ? e.message : String(e));
/** Серия недель — за полгода хватает */
const STREAK_WEEKS = 26;

export const CalendarStore = signalStore(
  withState<CalendarState>(() => {
    const today = todayLocal();
    return {
      today, month: monthOf(today), status: 'loading', error: null, entries: [], meals: [], water: [],
      kcalTarget: null, waterSettings: { customMl: null, weightKg: null }, weights: [], streakDates: null, perWeek: 3,
      selected: null,
    };
  }),
  withComputed(({ today, month, entries, meals, kcalTarget, streakDates, perWeek, selected, water, waterSettings, weights }) => ({
    calendar: computed(() => calendarMonth({
      month: month(),
      today: today(),
      workouts: entries().map((e) => ({ date: e.workout.date, isDeload: e.workout.isDeload })),
      meals: meals(),
      kcalTarget: kcalTarget(),
    })),
    isCurrentMonth: computed(() => month() === monthOf(today())),
    streak: computed(() => {
      const dates = streakDates();
      return dates ? trainingStreak(dates, perWeek(), today()).weeks : null;
    }),
    /** Шторка дня: тренировки, еда, вода, вес */
    day: computed(() => {
      const date = selected();
      if (!date) return null;
      const dayMeals = meals().filter((m) => m.date === date);
      const ml = water().filter((w) => w.date === date).reduce((s, w) => s + w.ml, 0);
      const s = waterSettings();
      const workouts: DayWorkout[] = entries()
        .filter((e) => e.workout.date === date)
        .map((entry) => ({
          entry,
          sets: entry.logs.reduce((n, l) => n + l.log.reps.filter((r) => r > 0).length, 0),
          volumeKg: Math.round(entry.logs.reduce((sum, l) => sum + logVolume(l.log), 0)),
        }));
      return {
        date,
        workouts,
        kcal: dayMeals.length ? Math.round(dayMeals.reduce((sum, m) => sum + m.kcal, 0)) : null,
        mealCount: dayMeals.length,
        waterMl: ml,
        waterTarget: waterTarget(s.customMl, s.weightKg),
        weightKg: weights().find((w) => w.date === date)?.weightKg ?? null,
      };
    }),
  })),
  withMethods((
    store,
    workouts = inject(WorkoutRepository),
    mealsRepo = inject(MealRepository),
    waterRepo = inject(WaterRepository),
    body = inject(BodyMetricRepository),
  ) => {
    const loadMonth = rxMethod<string>(
      pipe(
        tap((month) => patchState(store, { month, status: 'loading', error: null, selected: null })),
        // switchMap: листаешь месяцы быстро — ответ прошлого месяца отбрасывается
        switchMap((month) => {
          const first = monthFirst(month);
          const last = monthLast(month);
          return from(Promise.all([
            workouts.historyBetween(first, last),
            mealsRepo.kcalSince(first),
            waterRepo.since(first).catch((): WaterLog[] => []), // вода — украшение
          ])).pipe(
            tap(([entries, meals, water]) => patchState(store, {
              entries,
              meals: meals.filter((m) => m.date <= last),
              water: water.filter((w) => w.date <= last),
              status: 'ready',
            })),
            catchError((e: unknown) => { // внутри switchMap: ошибка одного месяца не убивает поток
              patchState(store, { status: 'error', error: message(e) });
              return EMPTY;
            }),
          );
        }),
      ),
    );

    /** То, что не зависит от месяца: норма, вода, вес, серия. Всё — украшения, ошибки не роняют экран */
    function loadOnce(): void {
      const today = store.today();
      void mealsRepo.targets().then((t) => patchState(store, { kcalTarget: t.kcal }), () => undefined);
      void waterRepo.settings().then((waterSettings) => patchState(store, { waterSettings }), () => undefined);
      void body.list().then((weights) => patchState(store, { weights }), () => undefined);
      void Promise.all([workouts.workoutDates(addDays(today, -7 * STREAK_WEEKS)), workouts.activeProgram()]).then(
        ([streakDates, program]) => patchState(store, { streakDates, perWeek: program?.days.length || 3 }),
        () => undefined,
      );
    }

    return {
      loadMonth,
      loadOnce,
      shift(n: number): void {
        const next = shiftMonth(store.month(), n);
        if (next <= monthOf(store.today())) loadMonth(next); // будущие месяцы пустые — не листаем
      },
      select(date: IsoDate | null): void {
        patchState(store, { selected: date });
      },
    };
  }),
  withHooks({
    onInit(store) {
      store.loadOnce();
      store.loadMonth(store.month());
    },
  }),
);
