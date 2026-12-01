// apps/web/src/entities/program/model/equipment.ts — снаряды: подпись и шаг прибавки по умолчанию для своих упражнений
import type { Equipment } from './program.types';

export const EQUIPMENT_OPTIONS: readonly { readonly value: Equipment; readonly label: string; readonly step: number | null }[] = [
  { value: 'barbell', label: 'Штанга', step: 2.5 },
  { value: 'dumbbell', label: 'Гантели', step: 2 },
  { value: 'machine', label: 'Тренажёр', step: 5 },
  { value: 'cable', label: 'Блок', step: 5 },
  { value: 'bodyweight', label: 'Свой вес', step: null }, // null — прогрессия повторами
];
