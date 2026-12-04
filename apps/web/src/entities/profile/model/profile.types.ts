// apps/web/src/entities/profile/model/profile.types.ts — настройки пользователя (таблица profiles)

export interface UserSettings {
  /** Имя в профиле; null — не задано (показываем имя из Telegram или начало почты) */
  readonly displayName: string | null;
  /** Отдых после подхода по умолчанию, секунды; 0 — выключен */
  readonly restDefaultSec: number;
  /** Вибрация, когда отдых кончился */
  readonly restVibrate: boolean;
  /** Напоминание в Telegram в день тренировки, если её ещё нет */
  readonly notifyWorkout: boolean;
  /** Напоминание в Telegram: еда не записана или белка мало */
  readonly notifyFood: boolean;
  /** Час напоминаний, 0–23, по поясу пользователя */
  readonly notifyWorkoutHour: number;
  readonly notifyFoodHour: number;
  /** Итоги недели в Telegram по воскресеньям вечером */
  readonly notifyWeekly: boolean;
  /** Учёт воды на экране питания и в истории; выключен — блоки воды не показываем */
  readonly trackWater: boolean;
}

/** Варианты отдыха в чипах: настройки и экран тренировки; 0 — выключен */
export const REST_CHOICES = [0, 30, 60, 90, 120, 180, 300] as const;

/** Пока не загрузили или строки профиля ещё нет — как default в БД */
export const DEFAULT_SETTINGS: UserSettings = {
  displayName: null, restDefaultSec: 120, restVibrate: true,
  notifyWorkout: true, notifyFood: true, notifyWorkoutHour: 18, notifyFoodHour: 21, notifyWeekly: true, trackWater: true,
};

/** Часы в выпадающем списке напоминаний */
export const NOTIFY_HOURS = [6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23] as const;
