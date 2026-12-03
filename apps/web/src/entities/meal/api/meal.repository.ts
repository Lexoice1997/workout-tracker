// apps/web/src/entities/meal/api/meal.repository.ts — контракт
import type { DatedKcal, IsoDate } from '@tracker/domain';
import type { Meal, MealInput, NutritionTargets } from '../model/meal.types';

export abstract class MealRepository {
  /** Приёмы пищи за день, по времени добавления */
  abstract byDate(date: IsoDate): Promise<Meal[]>;
  /** id null — insert, иначе update. Итоги КБЖУ считаются из items */
  abstract save(input: MealInput): Promise<Meal>;
  abstract remove(id: string): Promise<void>;
  /** Недавние приёмы пищи без повторов по названию — для «Повторить» */
  abstract recent(limit?: number): Promise<Meal[]>;
  /** Ккал каждого приёма пищи с даты (включительно) — для графика «вес и калории» */
  abstract kcalSince(from: IsoDate): Promise<DatedKcal[]>;
  abstract targets(): Promise<NutritionTargets>;
  abstract saveTargets(t: NutritionTargets): Promise<NutritionTargets>;
}
