// apps/web/src/entities/workout/model/day-plan.store.ts — план дня: программа, слоты, прошлые и сегодняшние подходы
// @ngrx/signals 22, Angular 22, RxJS 7. Общий для экранов «Сегодня» и «Тренировка»: у каждого свой экземпляр.
import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { rxMethod } from '@ngrx/signals/rxjs-interop';
import {
  cycleWeek, decide, isDeloadWeek, isoWeekday, nextPlan, pickDay, relevantLast, trainingStreak,
  type ActiveProgram, type Exercise, type IsoDate, type Plan, type PlanSlot, type SetLog, type Workout,
} from '@tracker/domain';
import { todayLocal } from '@web/shared/lib/local-date';
import { uuid } from '@web/shared/lib/uuid';
import { catchError, EMPTY, from, pipe, switchMap, tap } from 'rxjs';
import { WorkoutRepository } from '../api/workout.repository';

type Status = 'loading' | 'ready' | 'error';

interface DayPlanState {
  readonly date: string;
  readonly program: ActiveProgram | null;
  readonly programStatus: Status | 'empty'; // empty — активной программы нет
  readonly dayId: string | null;
  readonly slots: readonly PlanSlot[];
  readonly lastNormal: Readonly<Record<string, SetLog>>; // slotId → лог; Record, а не Map: state — простой объект
  readonly workout: Workout | null;                      // тренировка дня: из базы или новая (создастся при первом подходе)
  readonly todayLogs: Readonly<Record<string, SetLog>>;  // slotId (у добавленного упражнения — id лога) → записанный сегодня лог
  readonly extras: readonly PlanSlot[];                  // упражнения, добавленные по ходу тренировки: слот-заглушка, id = id лога
  readonly extraLast: Readonly<Record<string, SetLog>>;  // id заглушки → прошлый лог этого упражнения
  readonly catalog: readonly Exercise[] | null;          // каталог для «+ упражнение»; null — ещё не загружали
  readonly activeSlotId: string | null;                  // раскрытая карточка
  readonly dayStatus: Status;
  readonly error: string | null;
  readonly workoutDates: readonly IsoDate[] | null;      // для серии недель; null — ещё не загрузили
}

export interface ExerciseCardVm {
  readonly slot: PlanSlot;
  readonly plan: Plan;
  readonly last: SetLog | null;
  readonly logged: SetLog | null;
  readonly extra: boolean; // добавлено по ходу тренировки, в программе его нет
}

const DAY_MS = 86_400_000;
const weeksAgo = (date: IsoDate, weeks: number): IsoDate =>
  new Date(Date.parse(date) - weeks * 7 * DAY_MS).toISOString().slice(0, 10);

/** Ключ лога: слот программы, а у добавленного упражнения (слота нет) — сам id лога */
const keyOf = (l: SetLog): string => l.slotId ?? l.id;
const byId = (logs: readonly SetLog[]): Record<string, SetLog> => Object.fromEntries(logs.map((l) => [keyOf(l), l] as const));

/**
 * Слот-заглушка для упражнения вне программы. Схема — как в прошлый раз, если делал; иначе 3 × 8–12.
 * id = id лога: по нему лог перезаписывается после каждого подхода.
 */
function extraSlot(id: string, dayId: string, ex: Exercise, last: SetLog | null): PlanSlot {
  return {
    id,
    dayId,
    exerciseId: ex.id,
    name: ex.name,
    sets: Math.min(10, Math.max(1, last?.reps.length ?? 3)),
    repMin: last?.repMin || 8, // || — в старых логах бывает 0
    repMax: last?.repMax || 12,
    stepKg: ex.defaultStepKg,
    startKg: null,
    isMain: false,
  };
}

/** Первая незаписанная карточка — её и раскрываем */
const firstOpen = (slots: readonly PlanSlot[], logs: Readonly<Record<string, SetLog>>, after?: string): string | null => {
  const start = after ? slots.findIndex((s) => s.id === after) + 1 : 0;
  return [...slots.slice(start), ...slots.slice(0, start)].find((s) => !logs[s.id])?.id ?? null;
};

const message = (e: unknown): string => (e instanceof Error ? e.message : String(e));
const kg = (n: number) => new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 }).format(n);
const lowerFirst = (s: string) => s.charAt(0).toLocaleLowerCase('ru') + s.slice(1);
const repsText = (reps: readonly number[]) =>
  reps.length > 1 && reps.every((r) => r === reps[0]) ? `${reps[0]} во всех подходах` : reps.join(' · ');

/** «Совет на сегодня» по главному упражнению — та же логика прогрессии, что считает план */
function tipFor(card: ExerciseCardVm | null, deload: boolean): string | null {
  if (!card) return null;
  const { slot, plan, last } = card;
  const name = lowerFirst(slot.name);
  if (deload) return 'Неделя разгрузки: веса на 10% ниже, подходов столько же. Восстанавливаемся — сила вернётся с запасом.';
  if (!last) {
    return plan.weightKg !== null
      ? `Первый раз ${name}: начни с ${kg(plan.weightKg)} кг и следи за техникой.`
      : 'Первая тренировка: подбери рабочий вес — последний повтор тяжёлый, но чистый. Дальше приложение подскажет, когда прибавить.';
  }
  if (slot.stepKg === null) {
    return decide(slot, last) === 'add-reps'
      ? `В прошлый раз ${name}: ${repsText(last.reps)}. Сегодня добавь по повтору.`
      : `В прошлый раз ${name}: ${repsText(last.reps)}. Добей ${slot.repMax} во всех подходах.`;
  }
  const before = `В прошлый раз ${name} ${kg(last.weightKg)} кг × ${repsText(last.reps)}.`;
  return decide(slot, last) === 'add' && plan.weightKg !== null
    ? `${before} Сегодня пробуем ${kg(plan.weightKg)} кг.`
    : `${before} Сегодня тот же вес — добей ${slot.repMax} во всех подходах.`;
}

export const DayPlanStore = signalStore( // без providedIn: живёт, пока открыт экран
  withState<DayPlanState>({
    date: todayLocal(),
    program: null,
    programStatus: 'loading',
    dayId: null,
    slots: [],
    lastNormal: {},
    workout: null,
    todayLogs: {},
    extras: [],
    extraLast: {},
    catalog: null,
    activeSlotId: null,
    dayStatus: 'loading',
    error: null,
    workoutDates: null,
  }),
  withComputed(({ date, program, dayId, slots, lastNormal, todayLogs, workoutDates, extras, extraLast }) => {
    const day = computed(() => program()?.days.find((d) => d.id === dayId()) ?? null);
    const todayWeekday = computed(() => isoWeekday(date()));
    const isToday = computed(() => day()?.weekday === todayWeekday());
    /** Есть ли в программе тренировка на сегодня: от этого зависит подпись «сегодня отдых» */
    const isRestDay = computed(() => !(program()?.days.some((d) => d.weekday === todayWeekday()) ?? false));
    const week = computed(() => {
      const start = program()?.cycleStart;
      return start ? cycleWeek(start, date()) : null;
    });
    const deloadEvery = computed(() => program()?.deloadEvery ?? 6);
    const isDeload = computed(() => {
      const w = week();
      return w !== null && isDeloadWeek(w, deloadEvery());
    });
    /** Неделя внутри цикла: 1…6, а не 1…∞ */
    const weekInCycle = computed(() => {
      const w = week();
      return w === null || w < 1 ? null : ((w - 1) % deloadEvery()) + 1; // старт цикла в будущем — номера нет
    });
    const cards = computed<readonly ExerciseCardVm[]>(() =>
      slots().map((slot) => {
        const last = relevantLast(slot, lastNormal()[slot.id] ?? null); // упражнение в слоте могли заменить
        return { slot, last, plan: nextPlan(slot, last, isDeload()), logged: todayLogs()[slot.id] ?? null, extra: false };
      }),
    );
    /** Добавленные по ходу: прогрессия от прошлого раза этого упражнения, без привязки к слоту */
    const extraCards = computed<readonly ExerciseCardVm[]>(() =>
      extras().map((slot) => {
        const last = extraLast()[slot.id] ?? null;
        return { slot, last, plan: nextPlan(slot, last, isDeload()), logged: todayLogs()[slot.id] ?? null, extra: true };
      }),
    );
    /** Экран тренировки: программа и добавленные следом */
    const allCards = computed(() => [...cards(), ...extraCards()]);
    const loggedCount = computed(() => slots().filter((s) => todayLogs()[s.id]).length);
    /** Открыта запись за другую дату (из истории) */
    const isPastDate = computed(() => date() !== todayLocal());
    /** Главное упражнение дня: первое отмеченное «главным», иначе первое */
    const mainCard = computed(() => cards().find((c) => c.slot.isMain) ?? cards()[0] ?? null);
    const tip = computed(() => tipFor(mainCard(), isDeload()));
    /** ~2,5 минуты на подход с отдыхом + разминка, до 5 минут */
    const minutes = computed(() => Math.max(15, Math.round((cards().reduce((n, c) => n + c.plan.sets, 0) * 2.5 + 10) / 5) * 5));
    const streak = computed(() => {
      const dates = workoutDates();
      const days = program()?.days.length ?? 0;
      return dates && days ? trainingStreak(dates, days, todayLocal()) : null;
    });
    return {
      day, isToday, isRestDay, isPastDate, isDeload, weekInCycle, deloadEvery, cards, allCards, loggedCount, mainCard, tip, minutes, streak,
    };
  }),
  withMethods((store, repo = inject(WorkoutRepository)) => {
    /**
     * Данные дня. Слоты и сегодняшняя тренировка независимы → параллельно (Promise.all).
     * Последние логи зависят от id слотов → после.
     */
    const fetchDay = async (dayId: string) => {
      const date = store.date();
      const [slots, existing] = await Promise.all([repo.slotsByDay(dayId), repo.dayWorkout(dayId, date)]);
      const lastNormal = byId(await repo.lastNormalLogs(slots.map((s) => s.id)));
      const todayLogs = byId(existing?.logs ?? []);
      const workout: Workout = existing?.workout ?? {
        id: uuid(), // в базу попадёт при первом подходе
        dayId,
        dayTitle: store.program()?.days.find((d) => d.id === dayId)?.title ?? '',
        date,
        isDeload: store.isDeload(),
        cardioMin: null,
        note: null,
        finishedAt: null,
      };
      const { extras, extraLast } = await restoreExtras(dayId, workout.id, existing?.logs ?? []);
      return { slots, lastNormal, workout, todayLogs, extras, extraLast, activeSlotId: firstOpen(slots, todayLogs) };
    };

    /**
     * Упражнения вне программы, уже записанные сегодня (лог без слота). Названия — из каталога.
     * Это украшение: без сети не роняем день, а показываем упражнение без названия.
     */
    async function restoreExtras(dayId: string, workoutId: string, logs: readonly SetLog[]) {
      const own = logs.filter((l) => !l.slotId);
      if (own.length === 0) return { extras: [] as PlanSlot[], extraLast: {} as Record<string, SetLog> };
      const [catalog, lasts] = await Promise.all([
        loadCatalog().catch((): readonly Exercise[] => []),
        Promise.all(own.map((l) => repo.lastExerciseLog(l.exerciseId, workoutId).catch(() => null))),
      ]);
      const extras = own.map((l, i) => {
        const ex: Exercise = catalog.find((e) => e.id === l.exerciseId)
          ?? { id: l.exerciseId, name: 'Упражнение', equipment: 'machine', defaultStepKg: l.weightKg > 0 ? 2.5 : null };
        return extraSlot(l.id, dayId, ex, lasts[i] ?? null);
      });
      const extraLast: Record<string, SetLog> = {};
      own.forEach((l, i) => {
        const last = lasts[i];
        if (last) extraLast[l.id] = last;
      });
      return { extras, extraLast };
    }

    /** Каталог: один раз за экран */
    async function loadCatalog(): Promise<readonly Exercise[]> {
      const cached = store.catalog();
      if (cached) return cached;
      const catalog = await repo.catalog();
      patchState(store, { catalog });
      return catalog;
    }

    /**
     * Добавить упражнение в эту тренировку (в программу не попадает). В базу — с первым подходом.
     * @returns id карточки (слот-заглушка)
     */
    async function addExtra(ex: Exercise): Promise<string> {
      const workout = store.workout();
      const dayId = store.dayId();
      if (!workout || !dayId) throw new Error('Тренировка ещё не загрузилась');
      const last = await repo.lastExerciseLog(ex.id, workout.id).catch(() => null); // без сети — просто без «прошлого раза»
      const id = uuid();
      const catalog = store.catalog();
      patchState(store, {
        extras: [...store.extras(), extraSlot(id, dayId, ex, last)],
        extraLast: last ? { ...store.extraLast(), [id]: last } : store.extraLast(),
        catalog: catalog && !catalog.some((e) => e.id === ex.id) ? [...catalog, ex] : catalog, // своё новое — сразу в список
      });
      return id;
    }

    /** Убрать добавленное упражнение, пока по нему ничего не записано (записанное — уже в базе) */
    function removeExtra(id: string): void {
      if (store.todayLogs()[id]) return;
      patchState(store, { extras: store.extras().filter((s) => s.id !== id) });
    }

    const selectDay = rxMethod<string>(
      pipe(
        tap((dayId) => patchState(store, { dayId, dayStatus: 'loading', error: null })), // tap — сайд-эффект: показать лоадер
        switchMap((dayId) => // switchMap: быстрый тап по другому дню — ответ предыдущего запроса отбрасывается
          from(fetchDay(dayId)).pipe(
            tap((data) => patchState(store, { ...data, dayStatus: 'ready' })),
            catchError((e: unknown) => { // ловим ВНУТРИ switchMap, иначе одна ошибка убьёт весь поток
              patchState(store, { dayStatus: 'error', error: message(e) });
              return EMPTY;
            }),
          ),
        ),
      ),
    );

    /**
     * @param opts.date — дата записи (по умолчанию сегодня): из истории можно открыть прошлую тренировку
     * @param opts.dayId — конкретный день программы; иначе выбираем автоматически
     * @param opts.streak — загрузить даты тренировок для серии недель (экран «Сегодня»)
     */
    async function load(opts: { date?: string; dayId?: string; streak?: boolean } = {}): Promise<void> {
      patchState(store, { programStatus: 'loading', error: null, date: opts.date ?? todayLocal() });
      if (opts.streak) {
        // серия — украшение: не ждём и не роняем экран, если не загрузилась
        repo.workoutDates(weeksAgo(todayLocal(), 26)).then(
          (workoutDates) => patchState(store, { workoutDates }),
          () => undefined,
        );
      }
      try {
        const program = await repo.activeProgram();
        const requested = program?.days.find((d) => d.id === opts.dayId);
        const pick = requested ? { day: requested, isToday: false } : program ? pickDay(program.days, store.date()) : null;
        if (!program || !pick) {
          patchState(store, { program, programStatus: 'empty' });
          return;
        }
        patchState(store, { program, programStatus: 'ready' });
        selectDay(pick.day.id);
      } catch (e) {
        patchState(store, { programStatus: 'error', error: message(e) });
      }
    }

    function retry(): void {
      const dayId = store.dayId();
      if (store.programStatus() === 'ready' && dayId) selectDay(dayId);
      else void load();
    }

    /** Тап по заголовку карточки: раскрыть, повторный тап — свернуть */
    function activate(slotId: string): void {
      patchState(store, { activeSlotId: store.activeSlotId() === slotId ? null : slotId });
    }

    /** Подход сохранён: отметить и раскрыть следующее незаписанное упражнение */
    function onSaved(log: SetLog): void {
      const todayLogs = { ...store.todayLogs(), [keyOf(log)]: log };
      if (!log.slotId) {
        patchState(store, { todayLogs }); // добавленное упражнение: раскрытую карточку «Сегодня» не трогаем
        return;
      }
      patchState(store, { todayLogs, activeSlotId: firstOpen(store.slots(), todayLogs, log.slotId) });
    }

    /** Сняли отметку с последнего подхода — лога больше нет. key — slotId, у добавленного упражнения id лога */
    function onRemoved(key: string): void {
      patchState(store, { todayLogs: Object.fromEntries(Object.entries(store.todayLogs()).filter(([k]) => k !== key)) });
    }

    /** Тренировка завершена: обновить итог в сторе */
    function onFinished(workout: Workout): void {
      patchState(store, { workout });
    }

    return { load, selectDay, retry, activate, onSaved, onRemoved, onFinished, loadCatalog, addExtra, removeExtra };
  }),
);
