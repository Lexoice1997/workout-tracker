// apps/web/src/features/export-data/model/export.ts — сборка JSON/CSV, чистые функции
export interface ExportSet {
  readonly exercise: string;
  readonly weightKg: number;
  readonly reps: readonly number[];
  readonly repMin: number;
  readonly repMax: number;
}

export interface ExportWorkout {
  readonly date: string;
  readonly day: string;
  readonly isDeload: boolean;
  readonly cardioMin: number | null;
  readonly note: string | null;
  readonly finishedAt: string | null;
  readonly sets: readonly ExportSet[];
}

export interface ExportMeal {
  readonly date: string;
  readonly slot: string;
  readonly title: string;
  readonly kcal: number;
  readonly proteinG: number;
  readonly fatG: number;
  readonly carbsG: number;
  readonly note: string | null;
  readonly items: unknown; // состав как в базе — для JSON-бэкапа
}

export interface ExportWater {
  readonly date: string;
  readonly ml: number;
}

export interface ExportBody {
  readonly date: string;
  readonly weight_kg: number | null;
  readonly waist_cm: number | null;
  readonly chest_cm: number | null;
  readonly biceps_r_cm: number | null;
  readonly biceps_l_cm: number | null;
}

export interface ExportBundle {
  readonly app: 'workout-tracker';
  readonly version: 2; // 2: + питание и вода
  readonly exportedAt: string;
  readonly workouts: readonly ExportWorkout[];
  readonly meals: readonly ExportMeal[];
  readonly water: readonly ExportWater[];
  readonly bodyMetrics: readonly ExportBody[];
  readonly goals: readonly Record<string, unknown>[];
  readonly program: unknown;
}

const HEADER = ['date', 'day', 'deload', 'exercise', 'weight_kg', 'sets', 'reps', 'rep_min', 'rep_max', 'cardio_min', 'note'];

/** RFC 4180 + защита от формул: «=СУММ(…)» в заметке не выполнится при открытии в таблице */
export function csvCell(v: string | number | boolean | null): string {
  if (v === null) return '';
  let s = String(v);
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** BOM: Excel без него открывает UTF-8 кракозябрами; Google Sheets его просто игнорирует */
const table = (rows: readonly (readonly (string | number | boolean | null)[])[]): string =>
  '\uFEFF' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';

const MEALS_HEADER = ['date', 'slot', 'title', 'kcal', 'protein_g', 'fat_g', 'carbs_g', 'water_ml', 'note'];
const BODY_HEADER = ['date', 'weight_kg', 'waist_cm', 'chest_cm', 'biceps_r_cm', 'biceps_l_cm'];

/** Строка на приём пищи; вода — одной строкой на день (slot = water), чтобы таблица не раздувалась от стаканов */
export function mealsCsv(meals: readonly ExportMeal[], water: readonly ExportWater[]): string {
  const byDay = new Map<string, number>();
  for (const w of water) byDay.set(w.date, (byDay.get(w.date) ?? 0) + w.ml);
  const rows = [
    ...meals.map((m) => [m.date, m.slot, m.title, m.kcal, m.proteinG, m.fatG, m.carbsG, null, m.note] as const),
    ...[...byDay].map(([date, ml]) => [date, 'water', null, null, null, null, null, ml, null] as const),
  ].sort((a, b) => a[0].localeCompare(b[0])); // стабильная сортировка: внутри дня — еда по порядку, вода в конце
  return table([MEALS_HEADER, ...rows]);
}

export function bodyCsv(body: readonly ExportBody[]): string {
  return table([BODY_HEADER, ...body.map((b) => [b.date, b.weight_kg, b.waist_cm, b.chest_cm, b.biceps_r_cm, b.biceps_l_cm])]);
}

/** Строка на упражнение тренировки; тренировка без подходов — одна строка с пустым упражнением */
export function toCsv(workouts: readonly ExportWorkout[]): string {
  const rows = workouts.flatMap((w) => {
    const base = (s: ExportSet | null) => [
      w.date, w.day, w.isDeload, s?.exercise ?? null, s?.weightKg ?? null, s?.reps.length ?? null,
      s ? s.reps.join(' ') : null, s?.repMin ?? null, s?.repMax ?? null, w.cardioMin, w.note,
    ];
    return w.sets.length ? w.sets.map(base) : [base(null)];
  });
  return table([HEADER, ...rows]);
}

export type CsvKind = 'workouts' | 'meals' | 'body';
export const exportFileName = (ext: 'json' | 'csv', today: string, kind?: CsvKind) =>
  `workout-tracker${kind ? `-${kind}` : ''}-${today}.${ext}`;
