// apps/web/src/entities/exercise/api/exercise.repository.ts — карточка упражнения: каталог + вся история подходов
import type { ExerciseDetail, ExerciseSession } from '../model/exercise.types';

export abstract class ExerciseRepository {
  /** null — нет такого или чужое (RLS) */
  abstract detail(id: string): Promise<ExerciseDetail | null>;
  /** Все тренировки с упражнением, свежие сверху (с разгрузками — фильтрует потребитель) */
  abstract sessions(id: string): Promise<ExerciseSession[]>;
  /** exerciseId → media_slug: только упражнения с фото (каталог); для миниатюр в списках */
  abstract mediaSlugs(): Promise<ReadonlyMap<string, string>>;
}
