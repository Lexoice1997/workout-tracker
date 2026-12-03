// apps/web/src/entities/workout/api/workout.repository.ts — контракт: UI и сторы знают только его
import type { ActiveProgram, Exercise, IsoDate, PlanSlot, SetLog, Workout } from '@tracker/domain';
import type { HistoryEntry } from '../lib/workout.mapper';

export interface DayWorkout {
  readonly workout: Workout;
  readonly logs: readonly SetLog[];
}

export abstract class WorkoutRepository {
  /** Активная программа пользователя с днями; null — программы нет */
  abstract activeProgram(): Promise<ActiveProgram | null>;
  /** Слоты дня с названиями из каталога, по порядку */
  abstract slotsByDay(dayId: string): Promise<PlanSlot[]>;
  /** Последний лог каждого слота вне разгрузочных недель */
  abstract lastNormalLogs(slotIds: readonly string[]): Promise<SetLog[]>;
  /** Тренировка этого дня программы на эту дату с уже записанными подходами; null — ещё не начинал */
  abstract dayWorkout(dayId: string, date: IsoDate): Promise<DayWorkout | null>;
  /** Создаёт тренировку при первом подходе (если её нет) и сохраняет/перезаписывает лог упражнения */
  abstract saveSetLog(workout: Workout, log: SetLog): Promise<SetLog>;
  /** Отдых после подхода для упражнения программы; null — по умолчанию из настроек */
  abstract setSlotRest(slotId: string, restSec: number | null): Promise<void>;
  /** Заменить упражнение в слоте программы навсегда */
  abstract replaceSlotExercise(slotId: string, exerciseId: string): Promise<void>;
  /** Удаляет лог упражнения: сняли отметку с последнего подхода */
  abstract deleteSetLog(logId: string, workoutId: string): Promise<void>;
  /** Итог тренировки: кардио, заметка, отметка «завершена» */
  abstract finishWorkout(workoutId: string, finish: { cardioMin: number | null; note: string | null }): Promise<Workout>;
  /** Последние тренировки, новые сверху, с подходами и названиями упражнений */
  abstract history(limit?: number): Promise<HistoryEntry[]>;
  /** Тренировки за период (включительно) с подходами — для календаря */
  abstract historyBetween(from: IsoDate, to: IsoDate): Promise<HistoryEntry[]>;
  /** Удаляет тренировку; подходы удаляются каскадом */
  abstract deleteWorkout(workoutId: string): Promise<void>;
  /** Даты тренировок начиная с since — для серии недель */
  abstract workoutDates(since: IsoDate): Promise<IsoDate[]>;
  /** Лучший расчётный максимум (e1RM) упражнения за всё время, кроме этой тренировки; null — истории нет */
  abstract bestE1rm(exerciseId: string, excludeWorkoutId: string): Promise<number | null>;
  /** Каталог упражнений (общие и свои) — для упражнений, добавленных по ходу тренировки */
  abstract catalog(): Promise<Exercise[]>;
  /** Последний лог упражнения вне разгрузки, кроме этой тренировки; null — ни разу не делал */
  abstract lastExerciseLog(exerciseId: string, excludeWorkoutId: string): Promise<SetLog | null>;
}
