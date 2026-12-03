// apps/web/src/entities/exercise/index.ts — public API: карточка упражнения
export { ExerciseRepository } from './api/exercise.repository';
export { SupabaseExerciseRepository } from './api/supabase-exercise.repository';
export { BODY_PARTS, type BodyPart, type ExerciseDetail, type ExerciseSession } from './model/exercise.types';
export { ExerciseMediaStore } from './model/exercise-media.store';
export { ExerciseThumb } from './ui/exercise-thumb';
