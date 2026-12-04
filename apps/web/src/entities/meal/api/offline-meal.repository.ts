// apps/web/src/entities/meal/api/offline-meal.repository.ts — декоратор над Supabase:
// без сети приём пищи уходит в общую очередь (shared/lib/outbox) и сразу виден на экране.
import { inject, Injectable } from '@angular/core';
import { sumMacros, type DatedKcal, type DatedMacros, type IsoDate } from '@tracker/domain';
import { isNetworkError } from '@web/shared/lib/network-error';
import { Outbox } from '@web/shared/lib/outbox';
import { uuid } from '@web/shared/lib/uuid';
import type { Meal, MealInput, NutritionTargets } from '../model/meal.types';
import { MealRepository } from './meal.repository';
import { SupabaseMealRepository } from './supabase-meal.repository';

const SAVE = 'meal-save';
const REMOVE = 'meal-remove';

/** В очереди — уже с id (его генерирует клиент) и временем, чтобы порядок в списке не прыгал */
interface QueuedMeal {
  readonly input: MealInput & { readonly id: string };
  readonly createdAt: string;
}

const toMeal = ({ input, createdAt }: QueuedMeal): Meal => ({
  id: input.id,
  date: input.date,
  slot: input.slot,
  title: input.title,
  items: input.items,
  totals: sumMacros(input.items),
  source: input.source,
  note: input.note,
  createdAt,
});

/** Досылка очереди. Регистрируется при старте приложения (provideMealSync) — не ждёт открытия «Питания» */
@Injectable({ providedIn: 'root' })
export class MealSync {
  constructor() {
    const outbox = inject(Outbox);
    const remote = inject(SupabaseMealRepository);
    outbox.register<QueuedMeal>(SAVE, async (q) => void (await remote.save(q.input)));
    outbox.register<string>(REMOVE, (id) => remote.remove(id));
  }
}

@Injectable()
export class OfflineMealRepository extends MealRepository {
  private readonly remote = inject(SupabaseMealRepository);
  private readonly outbox = inject(Outbox);

  override async byDate(date: IsoDate): Promise<Meal[]> {
    const [queued, removed] = await Promise.all([this.outbox.list<QueuedMeal>(SAVE), this.outbox.list<string>(REMOVE)]);
    let server: Meal[] = [];
    try {
      server = await this.remote.byDate(date);
    } catch (e) {
      // без сети и без очереди показать нечего — пусть экран скажет об ошибке
      if (!isNetworkError(e) || !queued.some((q) => q.input.date === date)) throw e;
    }
    const byId = new Map(server.map((m) => [m.id, m]));
    for (const q of queued) {
      if (q.input.date === date) byId.set(q.input.id, toMeal(q)); // из очереди — новее серверного
      else byId.delete(q.input.id); // перенесли на другой день офлайн
    }
    for (const id of removed) byId.delete(id);
    return [...byId.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  override async save(input: MealInput): Promise<Meal> {
    const withId = { ...input, id: input.id ?? uuid() }; // id сразу: офлайн-запись потом не задвоится
    if (!navigator.onLine) return this.queue(withId);
    try {
      const saved = await this.remote.save(withId);
      await this.outbox.drop(SAVE, withId.id); // старая офлайн-версия не должна перезаписать новую
      return saved;
    } catch (e) {
      if (isNetworkError(e)) return this.queue(withId);
      throw e;
    }
  }

  override async remove(id: string): Promise<void> {
    await this.outbox.drop(SAVE, id);
    if (!navigator.onLine) return this.outbox.enqueue(REMOVE, id, id);
    try {
      await this.remote.remove(id);
    } catch (e) {
      if (!isNetworkError(e)) throw e;
      await this.outbox.enqueue(REMOVE, id, id); // удаление несуществующей строки безвредно
    }
  }

  // чтение справочного и настройки нормы — только с сетью
  override recent(limit?: number): Promise<Meal[]> {
    return this.remote.recent(limit);
  }

  override kcalSince(from: IsoDate): Promise<DatedKcal[]> {
    return this.remote.kcalSince(from);
  }

  override macrosBetween(from: IsoDate, to: IsoDate): Promise<DatedMacros[]> {
    return this.remote.macrosBetween(from, to);
  }

  override targets(): Promise<NutritionTargets> {
    return this.remote.targets();
  }

  override saveTargets(t: NutritionTargets): Promise<NutritionTargets> {
    return this.remote.saveTargets(t);
  }

  private async queue(input: MealInput & { readonly id: string }): Promise<Meal> {
    const q: QueuedMeal = { input, createdAt: new Date().toISOString() };
    await this.outbox.enqueue(SAVE, input.id, q);
    return toMeal(q);
  }
}
