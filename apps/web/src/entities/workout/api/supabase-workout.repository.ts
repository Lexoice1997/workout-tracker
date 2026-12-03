// apps/web/src/entities/workout/api/supabase-workout.repository.ts — реализация на supabase-js 2.x
import { inject, Injectable } from '@angular/core';
import { bestE1rm, type ActiveProgram, type Exercise, type IsoDate, type PlanSlot, type SetLog, type Workout } from '@tracker/domain';
import { SUPABASE } from '@web/shared/api';
import { LOCALE } from '@web/shared/i18n';
import { invalidateCaches, MemoryCache } from '@web/shared/lib/memory-cache';
import {
  logRowToSetLog, toActiveProgram, toExercise, toHistoryEntry, toPlanSlot, toSetLog, toSetLogInsert, toWorkout, toWorkoutInsert,
  type HistoryEntry,
} from '../lib/workout.mapper';
import { WorkoutRepository, type DayWorkout } from './workout.repository';

const LOG_COLUMNS = 'id, workout_id, program_exercise_id, exercise_id, rep_min, rep_max, weight_kg, reps, weights';
const WORKOUT_COLUMNS = 'id, day_id, day_title, date, is_deload, cardio_min, note, finished_at';

// Программа и слоты меняются редко и только явной правкой (invalidateCaches('program')) — не ходим за ними на каждый вход в тренировку.
// Подходы, «прошлый раз» и сама тренировка не кэшируются: от них зависит прогрессия.
const PROGRAM_TTL = 10 * 60_000;
const programCache = new MemoryCache<ActiveProgram | null>(PROGRAM_TTL, 'program');
const slotsCache = new MemoryCache<PlanSlot[]>(PROGRAM_TTL, 'program');

@Injectable({ providedIn: 'root' }) // root: им пользуется и очередь досылки (WorkoutOutbox)
export class SupabaseWorkoutRepository extends WorkoutRepository {
  private readonly sb = inject(SUPABASE);

  override async activeProgram(): Promise<ActiveProgram | null> {
    const hit = programCache.get('active');
    if (hit !== null) return hit;
    const { data, error } = await this.sb
      .from('programs')
      .select('id, title, cycle_start, deload_every, program_days(id, code, title, weekday, sort)')
      .eq('is_active', true)
      .not('user_id', 'is', null) // шаблоны (user_id = null) RLS тоже отдаёт — их не берём
      .maybeSingle();
    if (error) throw new Error(error.message);
    const program = data ? toActiveProgram(data) : null;
    if (program) programCache.set('active', program); // «программы нет» не кэшируем: её вот-вот создадут в знакомстве
    return program;
  }

  override async slotsByDay(dayId: string): Promise<PlanSlot[]> {
    const hit = slotsCache.get(dayId);
    if (hit) return hit;
    const { data, error } = await this.sb
      .from('program_exercises')
      .select('id, day_id, exercise_id, sets, rep_min, rep_max, step_kg, start_kg, is_main, rest_sec, exercises(name, default_step_kg, equipment)')
      .eq('day_id', dayId)
      .order('sort');
    if (error) throw new Error(error.message);
    const slots = (data ?? []).map(toPlanSlot);
    slotsCache.set(dayId, slots);
    return slots;
  }

  override async lastNormalLogs(slotIds: readonly string[]): Promise<SetLog[]> {
    if (slotIds.length === 0) return []; // пустой in() — лишний запрос
    const { data, error } = await this.sb
      .from('last_normal_set_logs')
      .select('*')
      .in('program_exercise_id', [...slotIds]);
    if (error) throw new Error(error.message);
    return (data ?? []).map(toSetLog).filter((l): l is SetLog => l !== null);
  }

  override async dayWorkout(dayId: string, date: IsoDate): Promise<DayWorkout | null> {
    const { data, error } = await this.sb
      .from('workouts')
      .select(`${WORKOUT_COLUMNS}, set_logs(${LOG_COLUMNS})`)
      .eq('day_id', dayId)
      .eq('date', date)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data ? { workout: toWorkout(data), logs: data.set_logs.map(logRowToSetLog) } : null;
  }

  override async saveSetLog(workout: Workout, log: SetLog): Promise<SetLog> {
    // 1) тренировка: создаём при первом подходе; если уже есть — ничего не трогаем (ON CONFLICT DO NOTHING)
    const w = await this.sb.from('workouts').upsert(toWorkoutInsert(workout), { onConflict: 'id', ignoreDuplicates: true });
    if (w.error) throw new Error(w.error.message);

    // 2) лог упражнения: тот же id → перезапись (кнопка «Изменить»)
    const { data, error } = await this.sb
      .from('set_logs')
      .upsert(toSetLogInsert(log), { onConflict: 'id' })
      .select(LOG_COLUMNS)
      .single();
    if (error) throw new Error(error.message);
    return logRowToSetLog(data);
  }

  override async setSlotRest(slotId: string, restSec: number | null): Promise<void> {
    const { error } = await this.sb.from('program_exercises').update({ rest_sec: restSec }).eq('id', slotId);
    if (error) throw new Error(error.message);
    invalidateCaches('program');
  }

  override async replaceSlotExercise(slotId: string, exerciseId: string): Promise<void> {
    // старт и шаг старого упражнения к новому не относятся: прогрессия начнётся со шага каталога
    const { error } = await this.sb
      .from('program_exercises')
      .update({ exercise_id: exerciseId, start_kg: null, step_kg: null })
      .eq('id', slotId);
    if (error) throw new Error(error.message);
    invalidateCaches('program');
  }

  override async deleteSetLog(logId: string): Promise<void> {
    const { error } = await this.sb.from('set_logs').delete().eq('id', logId);
    if (error) throw new Error(error.message);
  }

  override async finishWorkout(workoutId: string, finish: { cardioMin: number | null; note: string | null }): Promise<Workout> {
    const { data, error } = await this.sb
      .from('workouts')
      .update({ cardio_min: finish.cardioMin, note: finish.note, finished_at: new Date().toISOString() })
      .eq('id', workoutId)
      .select(WORKOUT_COLUMNS)
      .single();
    if (error) throw new Error(error.message);
    return toWorkout(data);
  }

  override async history(limit = 60): Promise<HistoryEntry[]> {
    const { data, error } = await this.sb
      .from('workouts')
      .select(`${WORKOUT_COLUMNS}, set_logs(${LOG_COLUMNS}, exercises(name), program_exercises(sort))`)
      .order('date', { ascending: false })
      .limit(limit);
    if (error) throw new Error(error.message);
    return (data ?? []).map(toHistoryEntry);
  }

  override async historyBetween(from: IsoDate, to: IsoDate): Promise<HistoryEntry[]> {
    const { data, error } = await this.sb
      .from('workouts')
      .select(`${WORKOUT_COLUMNS}, set_logs(${LOG_COLUMNS}, exercises(name), program_exercises(sort))`)
      .gte('date', from)
      .lte('date', to)
      .order('date');
    if (error) throw new Error(error.message);
    return (data ?? []).map(toHistoryEntry);
  }

  override async deleteWorkout(workoutId: string): Promise<void> {
    const { error } = await this.sb.from('workouts').delete().eq('id', workoutId);
    if (error) throw new Error(error.message);
  }

  override async workoutDates(since: IsoDate): Promise<IsoDate[]> {
    const { data, error } = await this.sb.from('workouts').select('date').gte('date', since).order('date');
    if (error) throw new Error(error.message);
    return (data ?? []).map((r) => r.date);
  }

  override async bestE1rm(exerciseId: string, excludeWorkoutId: string): Promise<number | null> {
    const { data, error } = await this.sb
      .from('set_logs')
      .select('weight_kg, reps, weights')
      .eq('exercise_id', exerciseId)
      .neq('workout_id', excludeWorkoutId)
      .gt('weight_kg', 0) // свой вес — не рекорд по килограммам
      .limit(1000);
    if (error) throw new Error(error.message);
    const best = Math.max(0, ...(data ?? []).map((r) =>
      bestE1rm({ weightKg: Number(r.weight_kg), reps: r.reps, weights: r.weights?.map(Number) ?? null })));
    return best > 0 ? best : null;
  }

  override async catalog(): Promise<Exercise[]> {
    const { data, error } = await this.sb.from('exercises').select('id, name, equipment, default_step_kg, muscle').order('name');
    if (error) throw new Error(error.message);
    // названия уже переведены (tc) — порядок по ним, а не по русским из базы
    return (data ?? []).map(toExercise).sort((a, b) => a.name.localeCompare(b.name, LOCALE));
  }

  override async lastExerciseLog(exerciseId: string, excludeWorkoutId: string): Promise<SetLog | null> {
    // свежие по правке, а самый поздний по дате тренировки выбираем здесь: order по полю связанной таблицы сортирует не те строки
    const { data, error } = await this.sb
      .from('set_logs')
      .select(`${LOG_COLUMNS}, workouts!inner(date, is_deload)`)
      .eq('exercise_id', exerciseId)
      .neq('workout_id', excludeWorkoutId)
      .eq('workouts.is_deload', false) // разгрузочный вес не годится в «прошлый раз»
      .order('updated_at', { ascending: false })
      .limit(20);
    if (error) throw new Error(error.message);
    const latest = [...(data ?? [])].sort((a, b) => b.workouts.date.localeCompare(a.workouts.date))[0];
    return latest ? logRowToSetLog(latest) : null;
  }
}
