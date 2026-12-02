// apps/web/src/entities/profile/api/supabase-profile.repository.ts — настройки в public.profiles (строка на пользователя)
import { inject, Injectable } from '@angular/core';
import type { TablesUpdate } from '@tracker/db-types';
import { SUPABASE } from '@web/shared/api';
import { DEFAULT_SETTINGS, type UserSettings } from '../model/profile.types';

@Injectable({ providedIn: 'root' })
export class SupabaseProfileRepository {
  private readonly sb = inject(SUPABASE);

  async settings(): Promise<UserSettings> {
    const { data, error } = await this.sb.from('profiles').select('display_name, rest_default_sec, rest_vibrate').maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return DEFAULT_SETTINGS; // строки ещё нет: создастся при первом сохранении
    return { displayName: data.display_name, restDefaultSec: data.rest_default_sec, restVibrate: data.rest_vibrate };
  }

  async save(patch: Partial<UserSettings>): Promise<void> {
    const row: TablesUpdate<'profiles'> = {};
    if (patch.displayName !== undefined) row.display_name = patch.displayName;
    if (patch.restDefaultSec !== undefined) row.rest_default_sec = patch.restDefaultSec;
    if (patch.restVibrate !== undefined) row.rest_vibrate = patch.restVibrate;
    // upsert: строки профиля может не быть (user_id — default auth.uid())
    const { error } = await this.sb.from('profiles').upsert(row, { onConflict: 'user_id' });
    if (error) throw new Error(error.message);
  }
}
