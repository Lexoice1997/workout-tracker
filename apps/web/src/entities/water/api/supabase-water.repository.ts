// apps/web/src/entities/water/api/supabase-water.repository.ts — supabase-js 2.x
import { inject, Injectable } from '@angular/core';
import type { IsoDate } from '@tracker/domain';
import { SUPABASE } from '@web/shared/api';
import { uuid } from '@web/shared/lib/uuid';
import type { WaterLog, WaterSettings } from '../model/water.types';
import { WaterRepository } from './water.repository';

const COLUMNS = 'id, date, ml, created_at';

const toModel = (r: { id: string; date: string; ml: number; created_at: string }): WaterLog => ({
  id: r.id, date: r.date, ml: r.ml, createdAt: r.created_at,
});

@Injectable({ providedIn: 'root' }) // root: им досылает очередь (WaterSync)
export class SupabaseWaterRepository extends WaterRepository {
  private readonly sb = inject(SUPABASE);

  override async byDate(date: IsoDate): Promise<WaterLog[]> {
    const { data, error } = await this.sb.from('water_logs').select(COLUMNS).eq('date', date).order('created_at');
    if (error) throw new Error(error.message);
    return (data ?? []).map(toModel);
  }

  /** id — от клиента, когда стакан выпит офлайн: повторная досылка не задвоит запись */
  override async add(date: IsoDate, ml: number, id?: string): Promise<WaterLog> {
    const { data, error } = await this.sb.from('water_logs').upsert({ id: id ?? uuid(), date, ml }, { onConflict: 'id' }).select(COLUMNS).single();
    if (error) throw new Error(error.message);
    return toModel(data);
  }

  override async since(from: IsoDate): Promise<WaterLog[]> {
    const { data, error } = await this.sb.from('water_logs').select(COLUMNS).gte('date', from).order('date');
    if (error) throw new Error(error.message);
    return (data ?? []).map(toModel);
  }

  override async remove(id: string): Promise<void> {
    const { error } = await this.sb.from('water_logs').delete().eq('id', id);
    if (error) throw new Error(error.message);
  }

  override async settings(): Promise<WaterSettings> {
    const [profile, weight] = await Promise.all([
      this.sb.from('profiles').select('water_target_ml').maybeSingle(),
      this.sb.from('body_metrics').select('weight_kg').not('weight_kg', 'is', null).order('date', { ascending: false }).limit(1).maybeSingle(),
    ]);
    if (profile.error) throw new Error(profile.error.message);
    return {
      customMl: profile.data?.water_target_ml ?? null,
      weightKg: weight.data?.weight_kg != null ? Number(weight.data.weight_kg) : null,
    };
  }

  override async saveTarget(ml: number | null): Promise<void> {
    // строки профиля может не быть — upsert; user_id подставит default auth.uid()
    const { error } = await this.sb.from('profiles').upsert({ water_target_ml: ml }, { onConflict: 'user_id' });
    if (error) throw new Error(error.message);
  }
}
