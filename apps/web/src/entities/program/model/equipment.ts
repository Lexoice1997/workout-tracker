// apps/web/src/entities/program/model/equipment.ts — снаряды: подпись и шаг прибавки по умолчанию для своих упражнений
import type { TKey } from '@web/shared/i18n';
import type { Equipment } from './program.types';

/** label — ключ словаря: переводить при показе ({{ e.label | t }} или t(e.label)) */
export const EQUIPMENT_OPTIONS: readonly { readonly value: Equipment; readonly label: TKey; readonly step: number | null }[] = [
  { value: 'barbell', label: 'equipment.barbell', step: 2.5 },
  { value: 'dumbbell', label: 'equipment.dumbbell', step: 2 },
  { value: 'machine', label: 'equipment.machine', step: 5 },
  { value: 'cable', label: 'equipment.cable', step: 5 },
  { value: 'bodyweight', label: 'equipment.bodyweight', step: null }, // null — прогрессия повторами
];
