// apps/web/src/pages/nutrition/model/nutrition.store.ts — @ngrx/signals 22
// Добавление и правка еды — в нижней шторке: меню → (фото/текст через ИИ | вручную | повторить) → форма → сохранить.
import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withHooks, withMethods, withState } from '@ngrx/signals';
import {
  addDays, daySummary, nutritionWeek, slotByHour, todayLocal, waterDay, waterTarget, type DatedMacros, type IsoDate,
} from '@tracker/domain';
import { MealRepository, type Meal, type MealDraft, type MealInput, type NutritionTargets } from '@web/entities/meal';
import { WaterRepository, type WaterLog, type WaterSettings } from '@web/entities/water';
import type { MealAiMode, MealAiResult } from '@web/features/log-meal';

/** Шаг шторки: меню действий, ИИ (фото/текст), форма приёма пищи, недавние блюда, калькулятор нормы */
export type MealSheet = 'menu' | 'ai' | 'form' | 'recent' | 'calc';

interface NutritionState {
  readonly today: IsoDate;
  readonly date: IsoDate;
  readonly meals: readonly Meal[];
  readonly targets: NutritionTargets;
  readonly status: 'loading' | 'ready' | 'error';
  readonly error: string | null;
  /** Открытый шаг шторки; null — шторка закрыта */
  readonly sheet: MealSheet | null;
  /** Форма: id записи для правки; null — новый приём пищи */
  readonly editingId: string | null;
  readonly aiMode: MealAiMode;
  /** Фото, выбранное прямо из меню: шаг ИИ сразу начинает с него */
  readonly aiFile: File | null;
  /** Черновик от ИИ для формы нового приёма пищи и что о нём сказать */
  readonly draft: MealDraft | null;
  readonly aiInfo: Omit<MealAiResult, 'draft'> | null;
  readonly editingTargets: boolean;
  readonly confirmDeleteId: string | null;
  readonly saving: boolean;
  readonly formError: string | null;
  /** «Повторить»: недавние блюда; null — ещё не загружали */
  readonly recent: readonly Meal[] | null;
  /** Последняя сохранённая запись — подсветить в списке */
  readonly justSavedId: string | null;
  /** Стаканы воды за выбранный день */
  readonly water: readonly WaterLog[];
  readonly waterSettings: WaterSettings;
  readonly waterError: string | null;
  /** Еда за последние 7 дней до сегодня — окно графика не двигается при выборе дня; null — грузится или не загрузилось */
  readonly weekMeals: readonly DatedMacros[] | null;
}

/** КБЖУ приёмов пищи одного дня в форме для недели */
const dayMacros = (meals: readonly Meal[], date: IsoDate): DatedMacros[] =>
  meals.filter((m) => m.date === date).map((m) => ({ date: m.date, ...m.totals }));

const message = (e: unknown): string => (e instanceof Error ? e.message : String(e));

/** Всё, что сбрасывается при закрытии шторки */
const CLOSED = { sheet: null, editingId: null, aiFile: null, draft: null, aiInfo: null, formError: null } as const;

export const NutritionStore = signalStore(
  withState<NutritionState>({
    today: todayLocal(), date: todayLocal(), meals: [], targets: { kcal: null, protein: null },
    status: 'loading', error: null, ...CLOSED, aiMode: 'photo',
    editingTargets: false, confirmDeleteId: null, saving: false, recent: null, justSavedId: null,
    water: [], waterSettings: { customMl: null, weightKg: null }, waterError: null, weekMeals: null,
  }),
  withComputed(({ meals, date, today, targets, editingId, water, waterSettings, weekMeals, status }) => ({
    /** Сводка «7 дней» — всегда до сегодня: тап по дню выбирает день, а график стоит на месте */
    week: computed(() => {
      const week = weekMeals();
      if (week === null) return null;
      // выбранный день — из meals, чтобы правки были видны сразу; пока он грузится — из снимка недели
      if (status() !== 'ready') return nutritionWeek(week, today(), today(), targets());
      const merged = [...week.filter((m) => m.date !== date()), ...dayMacros(meals(), date())];
      return nutritionWeek(merged, today(), today(), targets());
    }),
    waterSummary: computed(() => {
      const s = waterSettings();
      return waterDay(water().map((w) => w.ml), waterTarget(s.customMl, s.weightKg));
    }),
    summary: computed(() => daySummary(meals(), date(), targets())),
    isToday: computed(() => date() === today()),
    hasTargets: computed(() => targets().kcal !== null || targets().protein !== null),
    editingMeal: computed(() => meals().find((m) => m.id === editingId()) ?? null),
  })),
  withMethods((store, repo = inject(MealRepository), waterRepo = inject(WaterRepository)) => {
    let requestId = 0; // быстрые тапы по стрелкам: применяем только последний ответ

    async function loadDay(date: IsoDate): Promise<void> {
      const id = ++requestId;
      // уходим с дня — его правки остаются в снимке недели (иначе график показал бы данные до правки)
      const week = store.weekMeals();
      if (week !== null && store.status() === 'ready') {
        const prev = store.date();
        patchState(store, { weekMeals: [...week.filter((m) => m.date !== prev), ...dayMacros(store.meals(), prev)] });
      }
      patchState(store, { date, status: 'loading', error: null, ...CLOSED, confirmDeleteId: null, justSavedId: null });
      // вода — не повод ронять экран питания: не загрузилась — покажем пусто
      void waterRepo.byDate(date).then(
        (water) => id === requestId && patchState(store, { water, waterError: null }),
        () => id === requestId && patchState(store, { water: [] }),
      );
      try {
        const meals = await repo.byDate(date);
        if (id === requestId) patchState(store, { meals, status: 'ready' });
      } catch (e) {
        if (id === requestId) patchState(store, { status: 'error', error: message(e) });
      }
    }

    return {
      async init(): Promise<void> {
        // неделя — дополнение: грузим один раз, не загрузилась (офлайн) — карточку просто не показываем
        const today = store.today();
        void repo.macrosBetween(addDays(today, -6), today).then((weekMeals) => patchState(store, { weekMeals }), () => undefined);
        const [targets, waterSettings] = await Promise.all([
          repo.targets().catch(() => store.targets()),
          waterRepo.settings().catch(() => store.waterSettings()),
          loadDay(store.date()),
        ]);
        patchState(store, { targets, waterSettings });
      },
      reload: () => loadDay(store.date()),
      /** Тап по столбику «7 дней»: открыть этот день (будущее не открываем, как и стрелкой) */
      openDay(date: IsoDate): void {
        if (date !== store.date() && date <= store.today()) void loadDay(date);
      },
      shiftDay(days: number): void {
        const next = addDays(store.date(), days);
        if (next <= store.today()) void loadDay(next);
      },

      /** Кнопка «Добавить еду» внизу экрана */
      openMenu(): void {
        patchState(store, { ...CLOSED, sheet: 'menu', confirmDeleteId: null, editingTargets: false });
      },
      closeSheet(): void {
        patchState(store, CLOSED);
      },
      /** «Назад» внутри шторки: к меню (правка записи — просто закрыть) */
      backToMenu(): void {
        if (store.editingId()) patchState(store, CLOSED);
        else patchState(store, { ...CLOSED, sheet: 'menu' });
      },
      /** Новый приём пищи вручную */
      openManual(): void {
        patchState(store, { ...CLOSED, sheet: 'form' });
      },
      /** Правка записи из списка */
      edit(id: string): void {
        patchState(store, { ...CLOSED, sheet: 'form', editingId: id, confirmDeleteId: null, editingTargets: false });
      },
      /** Фото или текст через ИИ; file — фото уже выбрано в меню */
      openAi(mode: MealAiMode, file: File | null = null): void {
        patchState(store, { ...CLOSED, sheet: 'ai', aiMode: mode, aiFile: file });
      },
      /** ИИ посчитал — та же шторка, шаг формы с черновиком */
      onEstimated({ draft, ...info }: MealAiResult): void {
        patchState(store, { sheet: 'form', draft, aiInfo: info, aiMode: info.mode, aiFile: null });
      },
      /** «Повторить»: недавние блюда в шторке */
      async openRecent(): Promise<void> {
        patchState(store, { ...CLOSED, sheet: 'recent' });
        try {
          patchState(store, { recent: await repo.recent() });
        } catch (e) {
          patchState(store, { formError: message(e) });
        }
      },
      /** Записать то же блюдо ещё раз на выбранный день */
      async repeat(meal: Meal): Promise<void> {
        if (store.saving()) return;
        patchState(store, { saving: true, formError: null });
        try {
          const slot = store.isToday() ? slotByHour(new Date().getHours()) : meal.slot;
          const saved = await repo.save({
            id: null, date: store.date(), slot, title: meal.title, items: meal.items, source: 'manual', note: null,
          });
          patchState(store, { meals: [...store.meals(), saved], saving: false, justSavedId: saved.id, ...CLOSED });
        } catch (e) {
          patchState(store, { saving: false, formError: message(e) });
        }
      },
      /** Калькулятор нормы по полу, возрасту, росту, весу, активности и цели */
      openCalc(): void {
        patchState(store, { ...CLOSED, sheet: 'calc', editingTargets: false });
      },
      /** Калькулятор сохранил норму в профиль — показываем её сразу */
      onTargetsApplied(t: NutritionTargets): void {
        patchState(store, { targets: t, ...CLOSED });
      },
      editTargets(open: boolean): void {
        patchState(store, { editingTargets: open, ...CLOSED });
      },
      async save(input: MealInput): Promise<void> {
        if (store.saving()) return;
        patchState(store, { saving: true, formError: null });
        try {
          const saved = await repo.save(input);
          const rest = store.meals().filter((m) => m.id !== saved.id);
          patchState(store, { meals: [...rest, saved], saving: false, justSavedId: saved.id, ...CLOSED });
        } catch (e) {
          patchState(store, { saving: false, formError: message(e) });
        }
      },
      /** «Удалить» из формы: шторку закрываем, подтверждение — в списке */
      askDelete(id: string | null): void {
        patchState(store, { confirmDeleteId: id, ...(id ? CLOSED : {}) });
      },
      async remove(id: string): Promise<void> {
        if (store.saving()) return;
        patchState(store, { saving: true, formError: null });
        try {
          await repo.remove(id);
          patchState(store, { meals: store.meals().filter((m) => m.id !== id), saving: false, confirmDeleteId: null });
        } catch (e) {
          patchState(store, { saving: false, formError: message(e) });
        }
      },
      /** +стакан: сразу на экране, потом в базу; не сохранилось — убираем и показываем ошибку */
      async addWater(ml: number): Promise<void> {
        const date = store.date();
        const temp: WaterLog = { id: `tmp-${Date.now()}`, date, ml, createdAt: new Date().toISOString() };
        patchState(store, { water: [...store.water(), temp], waterError: null });
        try {
          const saved = await waterRepo.add(date, ml);
          patchState(store, { water: store.water().map((w) => (w.id === temp.id ? saved : w)) });
        } catch (e) {
          patchState(store, { water: store.water().filter((w) => w.id !== temp.id), waterError: message(e) });
        }
      },
      /** Отменить последний стакан дня */
      async undoWater(): Promise<void> {
        const last = store.water().at(-1);
        if (!last || last.id.startsWith('tmp-')) return; // ещё сохраняется — подождём
        patchState(store, { water: store.water().slice(0, -1), waterError: null });
        try {
          await waterRepo.remove(last.id);
        } catch (e) {
          patchState(store, { water: [...store.water(), last], waterError: message(e) });
        }
      },
      /** Своя цель по воде; null — снова от веса */
      async saveWaterTarget(ml: number | null): Promise<void> {
        await waterRepo.saveTarget(ml);
        patchState(store, { waterSettings: { ...store.waterSettings(), customMl: ml } });
      },
      async saveTargets(t: NutritionTargets): Promise<void> {
        if (store.saving()) return;
        patchState(store, { saving: true, formError: null });
        try {
          patchState(store, { targets: await repo.saveTargets(t), saving: false, editingTargets: false });
        } catch (e) {
          patchState(store, { saving: false, formError: message(e) });
        }
      },
    };
  }),
  withHooks({ onInit: (store) => void store.init() }),
);
