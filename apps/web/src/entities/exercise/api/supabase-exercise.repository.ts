// apps/web/src/entities/exercise/api/supabase-exercise.repository.ts — реализация на supabase-js 2.x
import { inject, Injectable } from '@angular/core';
import { SUPABASE } from '@web/shared/api';
import { toExerciseDetail, toSessions } from '../lib/exercise.mapper';
import type { ExerciseDetail, ExerciseSession } from '../model/exercise.types';
import { ExerciseRepository } from './exercise.repository';

/** Годы тренировок — это ~1000 логов одного упражнения; дальше не тянем */
const LOGS_LIMIT = 1500;

@Injectable({ providedIn: 'root' }) // root: миниатюры нужны на многих экранах (ExerciseMediaStore)
export class SupabaseExerciseRepository extends ExerciseRepository {
  private readonly sb = inject(SUPABASE);

  override async detail(id: string): Promise<ExerciseDetail | null> {
    const { data, error } = await this.sb
      .from('exercises')
      .select('id, user_id, name, equipment, default_step_kg, muscle, media_slug, youtube_id, video_url, secondary_muscles')
      .eq('id', id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data ? toExerciseDetail(data) : null;
  }

  override async sessions(id: string): Promise<ExerciseSession[]> {
    const { data, error } = await this.sb
      .from('set_logs')
      .select('id, workout_id, program_exercise_id, exercise_id, rep_min, rep_max, weight_kg, reps, weights, workouts!inner(date, day_title, is_deload)')
      .eq('exercise_id', id)
      .order('updated_at', { ascending: false })
      .limit(LOGS_LIMIT);
    if (error) throw new Error(error.message);
    return toSessions(data ?? []);
  }

  override async mediaSlugs(): Promise<ReadonlyMap<string, string>> {
    const { data, error } = await this.sb.from('exercises').select('id, media_slug').not('media_slug', 'is', null);
    if (error) throw new Error(error.message);
    return new Map((data ?? []).flatMap((r) => (r.media_slug ? [[r.id, r.media_slug] as const] : [])));
  }
}
