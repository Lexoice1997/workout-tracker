// libs/domain/src/progression/rest.ts — совет, сколько отдыхать между подходами.
// Ориентир — обзоры по отдыху (Schoenfeld 2016, de Salles 2009): тяжёлая база 3–5 мин, многосуставные 2–3,
// вспомогательные 1,5–2, изоляция 1–1,5, «на пампинг» (15+ повторов) — до минуты. Это совет, а не правило.
import type { PlanSlot } from '../models';

export type RestKind = 'strength' | 'compound' | 'accessory' | 'isolation' | 'endurance';

export interface RestAdvice {
  readonly kind: RestKind;
  /** Что ставить в таймер: нижняя граница диапазона, значение из REST_CHOICES (30/60/90/120/180/300) */
  readonly sec: number;
}

const SEC: Readonly<Record<RestKind, number>> = { strength: 180, compound: 120, accessory: 90, isolation: 60, endurance: 60 };

type RestInput = Pick<PlanSlot, 'repMin' | 'repMax' | 'isMain' | 'equipment'>;

export function restAdvice(s: RestInput): RestAdvice {
  const kind: RestKind =
    s.repMin >= 15 ? 'endurance'                              // много повторов — короткий отдых, держим насос
    : s.isMain && s.repMax <= 6 ? 'strength'                  // тяжёлая база на силу — восстановиться полностью
    : s.isMain || s.equipment === 'barbell' ? 'compound'      // штанга почти всегда многосуставная
    : s.equipment === 'dumbbell' || s.equipment === 'bodyweight' ? 'accessory'
    : 'isolation';                                            // тренажёр, блок, неизвестный снаряд
  return { kind, sec: SEC[kind] };
}
