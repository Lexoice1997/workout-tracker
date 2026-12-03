// apps/web/src/entities/exercise/model/exercise.types.ts — карточка упражнения: медиа, мышцы, история подходов
import type { Exercise, IsoDate, Muscle, SetLog } from '@tracker/domain';

/** Вспомогательные группы шире основных: ягодицы и предплечья основной группой у нас не бывают */
export type BodyPart = Muscle | 'glutes' | 'forearms';
export const BODY_PARTS: readonly BodyPart[] = [
  'chest', 'back', 'shoulders', 'quads', 'hamstrings', 'biceps', 'triceps', 'calves', 'core', 'glutes', 'forearms',
];

export interface ExerciseDetail extends Exercise {
  /** Своё упражнение пользователя: медиа и техники нет */
  readonly custom: boolean;
  readonly secondary: readonly BodyPart[];
  /** /exercises/<slug>-0.webp и -1.webp — старт и финиш; ключ текста техники */
  readonly mediaSlug: string | null;
  readonly youtubeId: string | null;
  /** Свой ролик (mp4/webm) — когда появится, показываем вместо фото */
  readonly videoUrl: string | null;
}

/** Упражнение в одной тренировке */
export interface ExerciseSession {
  readonly workoutId: string;
  readonly date: IsoDate;
  readonly dayTitle: string;
  readonly isDeload: boolean;
  readonly logs: readonly SetLog[];
}
