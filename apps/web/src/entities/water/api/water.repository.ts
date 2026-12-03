// apps/web/src/entities/water/api/water.repository.ts — контракт: UI знает только его
import type { IsoDate } from '@tracker/domain';
import type { WaterLog, WaterSettings } from '../model/water.types';

export abstract class WaterRepository {
  /** Стаканы за день, по времени */
  abstract byDate(date: IsoDate): Promise<WaterLog[]>;
  abstract add(date: IsoDate, ml: number): Promise<WaterLog>;
  abstract remove(id: string): Promise<void>;
  /** Стаканы с даты (включительно) — для календаря; суммирует вызывающий */
  abstract since(from: IsoDate): Promise<WaterLog[]>;
  abstract settings(): Promise<WaterSettings>;
  /** null — снова считать цель от веса */
  abstract saveTarget(ml: number | null): Promise<void>;
}
