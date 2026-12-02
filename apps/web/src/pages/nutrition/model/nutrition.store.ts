// apps/web/src/pages/nutrition/model/nutrition.store.ts — @ngrx/signals 22
// Добавление и правка еды — в нижней шторке: меню → (фото/текст через ИИ | вручную | повторить) → форма → сохранить.
import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withHooks, withMethods, withState } from '@ngrx/signals';
import { daySummary, slotByHour, type IsoDate } from '@tracker/domain';
import { MealRepository, type Meal, type MealDraft, type MealInput, type NutritionTargets } from '@web/entities/meal';
import type { MealAiMode, MealAiResult } from '@web/features/log-meal';
import { addDays } from '@web/shared/lib/iso-date';
import { todayLocal } from '@web/shared/lib/local-date';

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
}

const message = (e: unknown): string => (e instanceof Error ? e.message : String(e));

/** Всё, что сбрасывается при закрытии шторки */
const CLOSED = { sheet: null, editingId: null, aiFile: null, draft: null, aiInfo: null, formError: null } as const;

export const NutritionStore = signalStore(
  withState<NutritionState>({
    today: todayLocal(), date: todayLocal(), meals: [], targets: { kcal: null, protein: null },
    status: 'loading', error: null, ...CLOSED, aiMode: 'photo',
    editingTargets: false, confirmDeleteId: null, saving: false, recent: null, justSavedId: null,
  }),
  withComputed(({ meals, date, today, targets, editingId }) => ({
    summary: computed(() => daySummary(meals(), date(), targets())),
    isToday: computed(() => date() === today()),
    hasTargets: computed(() => targets().kcal !== null || targets().protein !== null),
    editingMeal: computed(() => meals().find((m) => m.id === editingId()) ?? null),
  })),
  withMethods((store, repo = inject(MealRepository)) => {
    let requestId = 0; // быстрые тапы по стрелкам: применяем только последний ответ

    async function loadDay(date: IsoDate): Promise<void> {
      const id = ++requestId;
      patchState(store, { date, status: 'loading', error: null, ...CLOSED, confirmDeleteId: null, justSavedId: null });
      try {
        const meals = await repo.byDate(date);
        if (id === requestId) patchState(store, { meals, status: 'ready' });
      } catch (e) {
        if (id === requestId) patchState(store, { status: 'error', error: message(e) });
      }
    }

    return {
      async init(): Promise<void> {
        const [targets] = await Promise.all([repo.targets().catch(() => store.targets()), loadDay(store.date())]);
        patchState(store, { targets });
      },
      reload: () => loadDay(store.date()),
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
