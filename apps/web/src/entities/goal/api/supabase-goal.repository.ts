// apps/web/src/entities/goal/api/supabase-goal.repository.ts — supabase-js 2.x
import { inject, Injectable } from '@angular/core';
import type { Tables } from '@tracker/db-types';
import { MUSCLES, type IsoDate, type Muscle, type MuscleSetLog } from '@tracker/domain';
import { SUPABASE } from '@web/shared/api';
import { lang, LOCALE, t, tc } from '@web/shared/i18n';
import { uuid } from '@web/shared/lib/uuid';
import type { ExerciseLog, ExerciseOption, GoalInput, GoalItem, TrainingCycle } from '../model/goal.types';
import { GoalRepository } from './goal.repository';

const GOAL_COLUMNS = 'id, exercise_id, target_kg, target_reps, deadline, exercises(name)';

type GoalRow = Pick<Tables<'goals'>, 'id' | 'exercise_id' | 'target_kg' | 'target_reps' | 'deadline'> & {
  readonly exercises: Pick<Tables<'exercises'>, 'name'> | null;
};

const toGoalItem = (r: GoalRow): GoalItem => ({
  id: r.id,
  name: r.exercises ? tc(r.exercises.name) : t('goal.exerciseDeleted'), // название каталога — на языке интерфейса
  goal: { exerciseId: r.exercise_id, targetKg: Number(r.target_kg), targetReps: r.target_reps, deadline: r.deadline },
});

const isMuscle = (m: string | null | undefined): m is Muscle => (MUSCLES as readonly string[]).includes(m ?? '');

@Injectable()
export class SupabaseGoalRepository extends GoalRepository {
  private readonly sb = inject(SUPABASE);

  override async activeGoals(): Promise<GoalItem[]> {
    const { data, error } = await this.sb.from('goals').select(GOAL_COLUMNS).is('achieved_at', null).order('deadline');
    if (error) throw new Error(error.message);
    return (data ?? []).map(toGoalItem);
  }

  override async exercises(): Promise<ExerciseOption[]> {
    const { data, error } = await this.sb.from('exercises').select('id, name').order('name');
    if (error) throw new Error(error.message);
    const options = (data ?? []).map((e) => ({ id: e.id, name: tc(e.name) }));
    // база сортирует по-русски; переведённые названия — заново, по алфавиту языка интерфейса
    return lang === 'ru' ? options : options.sort((a, b) => a.name.localeCompare(b.name, LOCALE));
  }

  override async logs(exerciseIds: readonly string[], since: IsoDate): Promise<ExerciseLog[]> {
    if (exerciseIds.length === 0) return [];
    const { data, error } = await this.sb
      .from('set_logs')
      .select('exercise_id, weight_kg, reps, weights, workouts!inner(date, is_deload)') // !inner: фильтр по тренировке отсекает строки
      .in('exercise_id', [...exerciseIds])
      .eq('workouts.is_deload', false) // разгрузка занижает веса и ломает темп
      .gte('workouts.date', since);
    if (error) throw new Error(error.message);
    return (data ?? []).map((r) => ({
      exerciseId: r.exercise_id,
      date: r.workouts.date,
      weightKg: Number(r.weight_kg),
      reps: r.reps,
      weights: r.weights?.map(Number) ?? null,
    }));
  }

  override async muscleLogs(since: IsoDate): Promise<MuscleSetLog[]> {
    // 5 недель логов — десятки строк на тренировку, сотни всего: в max-rows не упираемся
    const { data, error } = await this.sb
      .from('set_logs')
      .select('reps, workouts!inner(date, is_deload), exercises(muscle, secondary_muscles)')
      .eq('workouts.is_deload', false) // разгрузка — нарочно меньше объёма, среднее бы занизила
      .gte('workouts.date', since);
    if (error) throw new Error(error.message);
    return (data ?? []).map((r) => {
      const muscle = r.exercises?.muscle;
      return {
        date: r.workouts.date,
        muscle: isMuscle(muscle) ? muscle : null,
        secondary: r.exercises?.secondary_muscles ?? [],
        reps: r.reps,
      };
    });
  }

  override async cycle(): Promise<TrainingCycle | null> {
    const { data, error } = await this.sb
      .from('programs')
      .select('cycle_start, deload_every')
      .eq('is_active', true)
      .not('user_id', 'is', null)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data?.cycle_start ? { start: data.cycle_start, every: data.deload_every } : null;
  }

  override async save(input: GoalInput): Promise<GoalItem> {
    const { data, error } = await this.sb
      .from('goals')
      .upsert(
        {
          id: input.id ?? uuid(),
          exercise_id: input.exerciseId,
          target_kg: input.targetKg,
          target_reps: input.targetReps,
          deadline: input.deadline,
        },
        { onConflict: 'id' },
      )
      .select(GOAL_COLUMNS)
      .single();
    if (error) throw new Error(error.message);
    return toGoalItem(data);
  }

  override async remove(id: string): Promise<void> {
    const { error } = await this.sb.from('goals').delete().eq('id', id);
    if (error) throw new Error(error.message);
  }
}
