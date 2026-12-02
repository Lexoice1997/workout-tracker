// apps/web/src/entities/profile/model/profile.types.ts — настройки пользователя (таблица profiles)

export interface UserSettings {
  /** Имя в профиле; null — не задано (показываем имя из Telegram или начало почты) */
  readonly displayName: string | null;
  /** Отдых после подхода по умолчанию, секунды; 0 — выключен */
  readonly restDefaultSec: number;
  /** Вибрация, когда отдых кончился */
  readonly restVibrate: boolean;
}

/** Варианты отдыха в чипах: настройки и экран тренировки; 0 — выключен */
export const REST_CHOICES = [0, 30, 60, 90, 120, 180, 300] as const;

/** Пока не загрузили или строки профиля ещё нет — как default в БД */
export const DEFAULT_SETTINGS: UserSettings = { displayName: null, restDefaultSec: 120, restVibrate: true };
