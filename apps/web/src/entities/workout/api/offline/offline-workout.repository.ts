// apps/web/src/entities/workout/api/offline/offline-workout.repository.ts
// Декоратор над Supabase: запись без сети уходит в очередь, чтение подмешивает очередь.
import { inject, Injectable } from '@angular/core';
import type { ActiveProgram, Exercise, IsoDate, PlanSlot, SetLog, Workout } from '@tracker/domain';
import { t } from '@web/shared/i18n';
import type { HistoryEntry } from '../../lib/workout.mapper';
import { SupabaseWorkoutRepository } from '../supabase-workout.repository';
import { WorkoutRepository, type DayWorkout } from '../workout.repository';
import { isNetworkError } from '@web/shared/lib/network-error';
import { WorkoutOutbox } from './workout-outbox';

@Injectable()
export class OfflineWorkoutRepository extends WorkoutRepository {
  private readonly remote = inject(SupabaseWorkoutRepository);
  private readonly outbox = inject(WorkoutOutbox);
  private readonly known = new Map<string, Workout>(); // для оптимистичного ответа finishWorkout

  override activeProgram(): Promise<ActiveProgram | null> {
    return this.remote.activeProgram();
  }

  override slotsByDay(dayId: string): Promise<PlanSlot[]> {
    return this.remote.slotsByDay(dayId);
  }

  override lastNormalLogs(slotIds: readonly string[]): Promise<SetLog[]> {
    return this.remote.lastNormalLogs(slotIds);
  }

  override async dayWorkout(dayId: string, date: IsoDate): Promise<DayWorkout | null> {
    const server = await this.remote.dayWorkout(dayId, date); // без сети — из кэша service worker'а, если был
    const queuedWorkout = server?.workout ?? (await this.outbox.queuedWorkouts(dayId, date))[0] ?? null;
    if (!queuedWorkout) return null;

    const queued = await this.outbox.queuedLogs(queuedWorkout.id);
    const bySlot = new Map((server?.logs ?? []).map((l) => [l.slotId ?? l.id, l]));
    for (const q of queued) bySlot.set(q.log.slotId ?? q.log.id, q.log); // из очереди — новее серверного
    const finish = await this.outbox.queuedFinish(queuedWorkout.id);
    const workout: Workout = finish
      ? { ...queuedWorkout, ...finish.finish, finishedAt: finish.workout.finishedAt }
      : queuedWorkout;

    this.known.set(workout.id, workout);
    return { workout, logs: [...bySlot.values()] };
  }

  override async saveSetLog(workout: Workout, log: SetLog): Promise<SetLog> {
    this.known.set(workout.id, workout);
    if (!navigator.onLine) return this.queueLog(workout, log);
    try {
      const saved = await this.remote.saveSetLog(workout, log);
      await this.outbox.drop('set-log', log.id);
      return saved;
    } catch (e) {
      if (isNetworkError(e)) return this.queueLog(workout, log);
      throw e;
    }
  }

  override setSlotRest(slotId: string, restSec: number | null): Promise<void> {
    return this.remote.setSlotRest(slotId, restSec); // настройка программы — только с сетью
  }

  override replaceSlotExercise(slotId: string, exerciseId: string): Promise<void> {
    return this.remote.replaceSlotExercise(slotId, exerciseId); // правка программы — только с сетью
  }

  /** Без сети можно убрать только то, что ещё ждёт в очереди: серверную запись удалим, когда будет связь */
  override async deleteSetLog(logId: string, workoutId: string): Promise<void> {
    const queued = (await this.outbox.queuedLogs(workoutId)).some((q) => q.log.id === logId);
    if (queued) await this.outbox.drop('set-log', logId);
    if (!navigator.onLine) {
      if (queued) return;
      throw new Error(t('plan.offlineUncheck'));
    }
    await this.remote.deleteSetLog(logId);
  }

  override async finishWorkout(workoutId: string, finish: { cardioMin: number | null; note: string | null }): Promise<Workout> {
    const workout = this.known.get(workoutId);
    const optimistic = async (): Promise<Workout> => {
      if (!workout) throw new Error(t('plan.offlineFinish'));
      const done: Workout = { ...workout, ...finish, finishedAt: new Date().toISOString() };
      await this.outbox.enqueueFinish(done, finish);
      this.known.set(workoutId, done);
      return done;
    };
    if (!navigator.onLine) return optimistic();
    try {
      const saved = await this.remote.finishWorkout(workoutId, finish);
      await this.outbox.drop('finish', workoutId);
      return saved;
    } catch (e) {
      if (isNetworkError(e)) return optimistic();
      throw e;
    }
  }

  override historyBetween(from: IsoDate, to: IsoDate): Promise<HistoryEntry[]> {
    return this.remote.historyBetween(from, to);
  }

  override history(limit?: number): Promise<HistoryEntry[]> {
    return this.remote.history(limit);
  }

  override deleteWorkout(workoutId: string): Promise<void> {
    return this.remote.deleteWorkout(workoutId);
  }

  override workoutDates(since: IsoDate): Promise<IsoDate[]> {
    return this.remote.workoutDates(since);
  }

  override bestE1rm(exerciseId: string, excludeWorkoutId: string): Promise<number | null> {
    return this.remote.bestE1rm(exerciseId, excludeWorkoutId);
  }

  override catalog(): Promise<Exercise[]> {
    return this.remote.catalog();
  }

  override lastExerciseLog(exerciseId: string, excludeWorkoutId: string): Promise<SetLog | null> {
    return this.remote.lastExerciseLog(exerciseId, excludeWorkoutId);
  }

  private async queueLog(workout: Workout, log: SetLog): Promise<SetLog> {
    await this.outbox.enqueueLog(workout, log);
    return log; // в базу уйдёт тот же объект: id сгенерированы на клиенте, upsert идемпотентен
  }
}
