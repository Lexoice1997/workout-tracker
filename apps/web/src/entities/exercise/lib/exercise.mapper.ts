// apps/web/src/entities/exercise/lib/exercise.mapper.ts — строки Supabase → ExerciseDetail / ExerciseSession
import type { Tables } from '@tracker/db-types';
import { MUSCLES, type Exercise, type IsoDate, type Muscle, type SetLog } from '@tracker/domain';
import { tc } from '@web/shared/i18n';
import { BODY_PARTS, type BodyPart, type ExerciseDetail, type ExerciseSession } from '../model/exercise.types';

export type DetailRow = Pick<
  Tables<'exercises'>,
  'id' | 'user_id' | 'name' | 'equipment' | 'default_step_kg' | 'muscle' | 'media_slug' | 'youtube_id' | 'video_url' | 'secondary_muscles'
>;

type LogRow = Pick<Tables<'set_logs'>, 'id' | 'workout_id' | 'program_exercise_id' | 'exercise_id' | 'rep_min' | 'rep_max' | 'weight_kg' | 'reps' | 'weights'> & {
  readonly workouts: Pick<Tables<'workouts'>, 'date' | 'day_title' | 'is_deload'>;
};

export const toExerciseDetail = (r: DetailRow): ExerciseDetail => ({
  id: r.id,
  name: tc(r.name),
  equipment: r.equipment as Exercise['equipment'], // CHECK в БД: одно из пяти значений
  defaultStepKg: r.default_step_kg === null ? null : Number(r.default_step_kg),
  muscle: (MUSCLES as readonly string[]).includes(r.muscle ?? '') ? (r.muscle as Muscle) : null,
  custom: r.user_id !== null,
  secondary: r.secondary_muscles.filter((m): m is BodyPart => (BODY_PARTS as readonly string[]).includes(m)),
  mediaSlug: r.media_slug,
  youtubeId: r.youtube_id,
  videoUrl: r.video_url,
});

const toSetLog = (r: LogRow): SetLog => ({
  id: r.id,
  workoutId: r.workout_id,
  slotId: r.program_exercise_id,
  exerciseId: r.exercise_id,
  repMin: r.rep_min,
  repMax: r.rep_max,
  weightKg: Number(r.weight_kg),
  reps: r.reps,
  weights: r.weights?.map(Number) ?? null, // numeric[] из PostgREST может прийти строками
});

/** Логи → тренировки, свежие сверху; два слота одного упражнения в тренировке — одна запись */
export function toSessions(rows: readonly LogRow[]): ExerciseSession[] {
  const by = new Map<string, { date: IsoDate; dayTitle: string; isDeload: boolean; logs: SetLog[] }>();
  for (const r of rows) {
    const s = by.get(r.workout_id);
    if (s) s.logs.push(toSetLog(r));
    else by.set(r.workout_id, { date: r.workouts.date, dayTitle: tc(r.workouts.day_title), isDeload: r.workouts.is_deload, logs: [toSetLog(r)] });
  }
  return [...by]
    .map(([workoutId, s]) => ({ workoutId, ...s }))
    .sort((a, b) => b.date.localeCompare(a.date));
}
