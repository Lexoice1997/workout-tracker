// libs/domain/src/models.ts — @tracker/domain, без импортов Angular/Nest/Supabase
export type IsoDate = string; // 'YYYY-MM-DD' в поясе пользователя, НЕ new Date().toISOString()

/** Группа мышц: по ней подбирается замена упражнения */
export type Muscle = 'chest' | 'back' | 'shoulders' | 'quads' | 'hamstrings' | 'biceps' | 'triceps' | 'calves' | 'core';
export const MUSCLES: readonly Muscle[] = ['chest', 'back', 'shoulders', 'quads', 'hamstrings', 'biceps', 'triceps', 'calves', 'core'];

/** Упражнение из каталога */
export interface Exercise {
  readonly id: string;
  readonly name: string;
  readonly equipment: 'barbell' | 'dumbbell' | 'machine' | 'cable' | 'bodyweight';
  readonly defaultStepKg: number | null;
  /** null/нет — своё упражнение без группы */
  readonly muscle?: Muscle | null;
}

/** День программы: «Верх B», вторник */
export interface ProgramDay {
  readonly id: string;
  readonly code: string;           // 'tue-upper-b'
  readonly title: string;
  readonly weekday: number | null; // ISO: 1 = Пн … 7 = Вс; null — день без привязки к дате
  readonly sort: number;
}

/** Активная программа с днями и настройками цикла */
export interface ActiveProgram {
  readonly id: string;
  readonly title: string;
  readonly cycleStart: IsoDate | null;
  readonly deloadEvery: number;
  readonly days: readonly ProgramDay[]; // отсортированы по sort
}

/** Слот: упражнение в дне программы. Прогрессия считается по слоту. */
export interface PlanSlot {
  readonly id: string;
  readonly dayId: string;
  readonly exerciseId: string;
  readonly name: string;          // из каталога, для UI
  readonly sets: number;
  readonly repMin: number;
  readonly repMax: number;
  readonly stepKg: number | null; // уже с подставленным default_step_kg; null → прогрессия повторами
  readonly startKg: number | null;
  readonly isMain: boolean;
  /** Отдых после подхода, секунды: null/нет — по умолчанию из настроек, 0 — выключен */
  readonly restSec?: number | null;
  /** Снаряд из каталога: для штанги показываем разминку и блины */
  readonly equipment?: Exercise['equipment'] | null;
}

export interface SetLog {
  readonly id: string;
  readonly workoutId: string;
  readonly slotId: string | null;   // null — слот удалили из программы
  readonly exerciseId: string;
  readonly repMin: number;          // снимок диапазона для истории
  readonly repMax: number;
  readonly weightKg: number;       // рабочий вес: максимальный из подходов
  readonly reps: readonly number[]; // [6, 6, 5, 5]
  /** Вес каждого подхода, той же длины, что reps; нет/null — все подходы с weightKg (старые записи) */
  readonly weights?: readonly number[] | null;
}

export interface Workout {
  readonly id: string;
  readonly dayId: string | null;
  readonly dayTitle: string;
  readonly date: IsoDate;
  readonly isDeload: boolean;
  readonly cardioMin: number | null;
  readonly note: string | null;
  readonly finishedAt: string | null; // ISO timestamp; null — тренировка в процессе
}
