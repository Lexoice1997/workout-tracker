// apps/web/src/entities/workout/api/offline/outbox.db.ts — dexie 4.4.x: очередь неотправленных записей
import type { Dexie, EntityTable } from 'dexie';
import type { SetLog, Workout } from '@tracker/domain';

interface Base {
  seq?: number;          // автоинкремент = порядок отправки (FIFO)
  key: string;           // log.id / workout.id — повторная правка заменяет запись, а не дублирует
  createdAt: number;
}

export interface QueuedLog extends Base {
  kind: 'set-log';
  workout: Workout;      // вместе с логом: тренировка создаётся при отправке первого подхода
  log: SetLog;
}

export interface QueuedFinish extends Base {
  kind: 'finish';
  workout: Workout;
  finish: { cardioMin: number | null; note: string | null };
}

export type OutboxItem = QueuedLog | QueuedFinish;

export type OutboxDb = Dexie & { outbox: EntityTable<OutboxItem, 'seq'> };

let db: Promise<OutboxDb> | null = null;

/** База очереди. Dexie (~130 kB) грузится при первом обращении, а не в стартовом бандле */
export function outboxDb(): Promise<OutboxDb> {
  db ??= import('dexie').then(({ default: DexieClass }) => {
    const d = new DexieClass('workout-tracker') as OutboxDb;
    d.version(1).stores({ outbox: '++seq, key, kind' }); // индексы: seq (PK), key, kind
    return d;
  });
  return db;
}
