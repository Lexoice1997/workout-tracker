// apps/web/src/entities/program/model/program.types.ts
import type { PlanSlot, ProgramDay } from '@tracker/domain';

export type { ProgramDay };

export type Equipment = 'barbell' | 'dumbbell' | 'machine' | 'cable' | 'bodyweight';

export interface CatalogExercise {
  readonly id: string;
  readonly name: string;
  readonly equipment: Equipment;
  readonly defaultStepKg: number | null; // null — свой вес, прогрессия повторами
}

/** Слот для редактора: PlanSlot + то, что нужно знать, откуда взялся шаг */
export interface ProgramSlot extends PlanSlot {
  readonly sort: number;
  readonly ownStepKg: number | null; // step_kg слота; null — берётся шаг каталога (PlanSlot.stepKg уже итоговый)
}

export interface ProgramDayWithSlots {
  readonly day: ProgramDay;
  readonly slots: readonly ProgramSlot[];
}

export interface ProgramTree {
  readonly id: string;
  readonly title: string;
  readonly cycleStart: string | null;
  readonly deloadEvery: number;
  readonly days: readonly ProgramDayWithSlots[];
}

/** Своя неактивная программа: заготовка на будущий блок или прошлая, на которую можно вернуться */
export interface SavedProgram {
  readonly id: string;
  readonly title: string;
  readonly cycleStart: string | null;
  /** Для просмотра перед включением: дни и упражнения по порядку */
  readonly days: ProgramTemplate['days'];
}

export type TemplateLevel = 'beginner' | 'intermediate' | 'advanced';

/** Готовая программа из каталога (programs с user_id = null) — только для просмотра и копирования */
export interface ProgramTemplate {
  readonly id: string;
  readonly title: string;
  readonly description: string | null;
  readonly level: TemplateLevel | null;
  /** Стабильный ключ ('full-body-3', 'upper-lower-4' …): по нему знакомство выбирает программу */
  readonly key: string | null;
  readonly days: readonly {
    readonly title: string;
    readonly weekday: number | null;
    readonly exercises: readonly { readonly name: string; readonly sets: number; readonly repMin: number; readonly repMax: number }[];
  }[];
}

/** Ответы знакомства: сохраняются в профиль */
export interface TrainingPreferences {
  readonly goal: 'muscle' | 'strength' | 'lean' | 'fit';
  readonly experience: 'new' | 'mid' | 'pro';
  readonly daysPerWeek: number; // 2–5
}

/** Своё упражнение, создаётся прямо из формы слота */
export interface NewExercise {
  readonly name: string;
  readonly equipment: Equipment;
  readonly defaultStepKg: number | null;
}

export interface DayPatch {
  readonly title: string;
  readonly weekday: number | null; // 1 = пн … 7 = вс
}

export interface CyclePatch {
  readonly cycleStart: string;
  readonly deloadEvery: number;
}

/** Что меняет форма слота */
export interface SlotPatch {
  readonly exerciseId: string;
  readonly sets: number;
  readonly repMin: number;
  readonly repMax: number;
  readonly startKg: number | null;
  readonly stepKg: number | null; // null — по каталогу
  readonly isMain: boolean;
  readonly newExercise?: NewExercise | null; // задано → сначала создать упражнение, exerciseId игнорируется
}
