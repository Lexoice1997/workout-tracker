// apps/web/src/entities/water/model/water.types.ts
import type { IsoDate } from '@tracker/domain';

export interface WaterLog {
  readonly id: string;
  readonly date: IsoDate;
  readonly ml: number;
  readonly createdAt: string;
}

/** Из чего считается цель: своя (profiles.water_target_ml) или от последнего веса */
export interface WaterSettings {
  readonly customMl: number | null;
  readonly weightKg: number | null;
}
