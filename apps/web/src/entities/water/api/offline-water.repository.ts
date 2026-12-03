// apps/web/src/entities/water/api/offline-water.repository.ts — декоратор над Supabase:
// стакан без сети уходит в общую очередь (shared/lib/outbox) и сразу считается в дне.
import { inject, Injectable } from '@angular/core';
import type { IsoDate } from '@tracker/domain';
import { isNetworkError } from '@web/shared/lib/network-error';
import { Outbox } from '@web/shared/lib/outbox';
import { uuid } from '@web/shared/lib/uuid';
import type { WaterLog, WaterSettings } from '../model/water.types';
import { SupabaseWaterRepository } from './supabase-water.repository';
import { WaterRepository } from './water.repository';

const ADD = 'water-add';
const REMOVE = 'water-remove';

/** Досылка очереди. Регистрируется при старте приложения — не ждёт открытия «Питания» */
@Injectable({ providedIn: 'root' })
export class WaterSync {
  constructor() {
    const outbox = inject(Outbox);
    const remote = inject(SupabaseWaterRepository);
    outbox.register<WaterLog>(ADD, async (w) => void (await remote.add(w.date, w.ml, w.id)));
    outbox.register<string>(REMOVE, (id) => remote.remove(id));
  }
}

@Injectable()
export class OfflineWaterRepository extends WaterRepository {
  private readonly remote = inject(SupabaseWaterRepository);
  private readonly outbox = inject(Outbox);

  override async byDate(date: IsoDate): Promise<WaterLog[]> {
    const [queued, removed] = await Promise.all([this.outbox.list<WaterLog>(ADD), this.outbox.list<string>(REMOVE)]);
    const mine = queued.filter((w) => w.date === date);
    let server: WaterLog[] = [];
    try {
      server = await this.remote.byDate(date);
    } catch (e) {
      if (!isNetworkError(e) || mine.length === 0) throw e;
    }
    const gone = new Set(removed);
    const byId = new Map([...server, ...mine].filter((w) => !gone.has(w.id)).map((w) => [w.id, w]));
    return [...byId.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  override async add(date: IsoDate, ml: number): Promise<WaterLog> {
    const log: WaterLog = { id: uuid(), date, ml, createdAt: new Date().toISOString() };
    const queue = async (): Promise<WaterLog> => {
      await this.outbox.enqueue(ADD, log.id, log);
      return log;
    };
    if (!navigator.onLine) return queue();
    try {
      return await this.remote.add(date, ml, log.id);
    } catch (e) {
      if (isNetworkError(e)) return queue();
      throw e;
    }
  }

  override async remove(id: string): Promise<void> {
    if (await this.outbox.drop(ADD, id)) return; // стакан ещё не уехал на сервер — просто забываем
    if (!navigator.onLine) return this.outbox.enqueue(REMOVE, id, id);
    try {
      await this.remote.remove(id);
    } catch (e) {
      if (!isNetworkError(e)) throw e;
      await this.outbox.enqueue(REMOVE, id, id);
    }
  }

  override since(from: IsoDate): Promise<WaterLog[]> {
    return this.remote.since(from);
  }

  override settings(): Promise<WaterSettings> {
    return this.remote.settings();
  }

  override saveTarget(ml: number | null): Promise<void> {
    return this.remote.saveTarget(ml);
  }
}
