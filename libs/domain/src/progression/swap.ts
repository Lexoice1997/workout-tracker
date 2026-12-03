// libs/domain/src/progression/swap.ts — @tracker/domain: чем заменить упражнение, если тренажёр занят.
import type { Exercise } from '../models';

/**
 * Аналоги: та же группа мышц, без самого упражнения и уже взятых в тренировку.
 * Сначала — на другом снаряде (тренажёр занят → берём гантели), внутри — порядок каталога.
 * Своё упражнение без группы — аналогов нет, UI покажет весь каталог.
 */
export function swapCandidates<E extends Exercise>(
  current: Pick<Exercise, 'id' | 'equipment' | 'muscle'>,
  catalog: readonly E[],
  taken: ReadonlySet<string> = new Set(),
): E[] {
  if (!current.muscle) return [];
  const same = catalog.filter((e) => e.muscle === current.muscle && e.id !== current.id && !taken.has(e.id));
  return [...same.filter((e) => e.equipment !== current.equipment), ...same.filter((e) => e.equipment === current.equipment)];
}
