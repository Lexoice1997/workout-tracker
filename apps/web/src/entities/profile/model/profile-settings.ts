// apps/web/src/entities/profile/model/profile-settings.ts — настройки на всё приложение: профиль, настройки, тренировка
import { inject, Injectable, signal } from '@angular/core';
import { SupabaseProfileRepository } from '../api/supabase-profile.repository';
import { DEFAULT_SETTINGS, type UserSettings } from './profile.types';

@Injectable({ providedIn: 'root' })
export class ProfileSettings {
  private readonly repo = inject(SupabaseProfileRepository);
  private readonly state = signal<UserSettings>(DEFAULT_SETTINGS);
  readonly settings = this.state.asReadonly();

  /** Каждый экран перечитывает: строка маленькая, а после смены аккаунта кэш был бы чужим */
  async load(): Promise<void> {
    try {
      this.state.set(await this.repo.settings());
    } catch {
      /* без сети — остаются последние известные (или по умолчанию) */
    }
  }

  /** Сразу на экране, потом в базу; не сохранилось — откат и ошибка наверх */
  async save(patch: Partial<UserSettings>): Promise<void> {
    const before = this.state();
    this.state.set({ ...before, ...patch });
    try {
      await this.repo.save(patch);
    } catch (e) {
      this.state.set(before);
      throw e;
    }
  }

  /** Выход из аккаунта: настройки следующего пользователя не должны мелькнуть чужими */
  reset(): void {
    this.state.set(DEFAULT_SETTINGS);
  }
}
