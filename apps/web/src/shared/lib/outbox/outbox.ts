// apps/web/src/shared/lib/outbox/outbox.ts — общая офлайн-очередь записей (dexie 4.4.x, RxJS 7).
// Сущности регистрируют обработчик своего вида (`meal-save`, `water-add`…), очередь хранит payload в IndexedDB
// и досылает по порядку, когда есть сеть. Подходы тренировки живут в своей очереди (WorkoutOutbox) — там связи между записями.
import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import type { Dexie, EntityTable } from 'dexie';
import { exhaustMap, filter, from, fromEvent, interval, merge } from 'rxjs';
import { isNetworkError } from '../network-error';

interface Entry {
  seq?: number;      // автоинкремент = порядок отправки
  kind: string;
  key: string;       // id записи: повторная правка заменяет элемент очереди, а не дублирует
  payload: unknown;
  createdAt: number;
}

type OutboxDb = Dexie & { items: EntityTable<Entry, 'seq'> };

/** Dexie (~130 kB) — отдельным чанком при первом обращении к очереди, не в стартовом бандле */
async function openDb(): Promise<OutboxDb> {
  const { default: DexieClass } = await import('dexie');
  const db = new DexieClass('tracker-outbox') as OutboxDb; // не 'workout-tracker': у той базы своя схема версий
  db.version(1).stores({ items: '++seq, kind, key, [kind+key]' });
  return db;
}

const message = (e: unknown): string => (e instanceof Error ? e.message : String(e));

@Injectable({ providedIn: 'root' })
export class Outbox {
  private dbPromise: Promise<OutboxDb> | null = null;
  private db(): Promise<OutboxDb> {
    this.dbPromise ??= openDb();
    return this.dbPromise;
  }
  private readonly handlers = new Map<string, (payload: unknown) => Promise<void>>();

  readonly pending = signal(0);
  readonly syncing = signal(false);
  /** Сервер отказал (не сеть): очередь стоит, пока пользователь не нажмёт «Повторить» */
  readonly lastError = signal<string | null>(null);

  constructor() {
    const destroy = inject(DestroyRef);
    merge(
      from(this.refreshCount()),
      fromEvent(window, 'online'),
      fromEvent(document, 'visibilitychange').pipe(filter(() => document.visibilityState === 'visible')),
      interval(30_000),
    )
      .pipe(
        filter(() => navigator.onLine && this.pending() > 0 && this.lastError() === null),
        exhaustMap(() => from(this.flush())), // пока досылаем — новые поводы игнорируем, без двойной отправки
        takeUntilDestroyed(destroy),
      )
      .subscribe();
  }

  /** Обработчик вида записи. Регистрировать при старте приложения — иначе очередь с прошлого раза будет ждать */
  register<P>(kind: string, handler: (payload: P) => Promise<void>): void {
    this.handlers.set(kind, handler as (payload: unknown) => Promise<void>);
    if (navigator.onLine && this.pending() > 0) void this.flush();
  }

  async enqueue<P>(kind: string, key: string, payload: P): Promise<void> {
    const db = await this.db(); // до транзакции: внутри неё ждать посторонний промис нельзя
    await db.transaction('rw', db.items, async () => {
      const existing = await db.items.where('[kind+key]').equals([kind, key]).first();
      const item: Entry = { kind, key, payload, createdAt: Date.now() };
      if (existing?.seq !== undefined) await db.items.update(existing.seq, item);
      else await db.items.add(item);
    });
    await this.refreshCount();
  }

  /** Убрать из очереди; true — элемент был */
  async drop(kind: string, key: string): Promise<boolean> {
    const n = await (await this.db()).items.where('[kind+key]').equals([kind, key]).delete();
    await this.refreshCount();
    return n > 0;
  }

  /** Неотправленные payload'ы вида — чтобы экран показывал их до синхронизации */
  async list<P>(kind: string): Promise<P[]> {
    try {
      return (await (await this.db()).items.where('kind').equals(kind).sortBy('seq')).map((i) => i.payload as P);
    } catch {
      return []; // IndexedDB недоступна — офлайна нет, показываем только серверное
    }
  }

  retry(): void {
    this.lastError.set(null);
    void this.flush();
  }

  /** Выход из аккаунта: чужие записи не должны уйти под следующим входом */
  async clear(): Promise<void> {
    try {
      await (await this.db()).items.clear();
    } catch {
      /* IndexedDB недоступна — и очереди не было */
    }
    this.pending.set(0);
    this.lastError.set(null);
  }

  async flush(): Promise<void> {
    if (this.syncing()) return;
    this.syncing.set(true);
    try {
      // виды без обработчика пропускаем (их сущность ещё не зарегистрировалась), порядок остальных сохраняем
      const db = await this.db();
      for (const item of await db.items.orderBy('seq').toArray()) {
        const handler = this.handlers.get(item.kind);
        if (!handler) continue;
        try {
          const fresh = await db.items.get(item.seq as number); // пока слали прошлые — могли поправить или удалить
          if (!fresh) continue;
          await handler(fresh.payload);
          await db.items.delete(item.seq as number);
          await this.refreshCount();
        } catch (e) {
          if (!isNetworkError(e)) this.lastError.set(message(e)); // сеть — тихо ждём следующего повода
          break;
        }
      }
    } finally {
      this.syncing.set(false);
    }
  }

  private async refreshCount(): Promise<void> {
    try {
      this.pending.set(await (await this.db()).items.count());
    } catch {
      this.pending.set(0); // приватный режим старого Safari — живём без офлайна
    }
  }
}
