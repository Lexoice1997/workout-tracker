// libs/domain/src/progression/muscle-volume.ts — @tracker/domain: рабочие подходы в неделю на мышечную группу.
// Объём — главный рычаг роста мышц: ориентир 10–20 подходов в неделю на группу. Меньше — мало стимула,
// больше — восстановление не успевает. Основная мышца упражнения — 1 подход, вспомогательная — 0,5.
import { addDays } from '../date/iso-date';
import { MUSCLES, type IsoDate, type Muscle } from '../models';
import { weekStart } from '../schedule/week';

export const VOLUME_RANGE = { low: 10, high: 20 } as const;
/** Сколько полных недель усреднять: одна неделя — шум (пропуск, отпуск), больше месяца — уже другая программа */
export const VOLUME_WEEKS = 4;

/** Лог упражнения без разгрузки: дата, мышцы упражнения и повторы по подходам */
export interface MuscleSetLog {
  readonly date: IsoDate;
  readonly muscle: Muscle | null;
  /** Вспомогательные группы как в базе: чужое (ягодицы, предплечья) просто не считается */
  readonly secondary: readonly string[];
  readonly reps: readonly number[];
}

export type VolumeZone = 'low' | 'ok' | 'high';

export interface MuscleVolume {
  readonly muscle: Muscle;
  /** Среднее за полные недели (null — полных недель с тренировками ещё нет) */
  readonly avg: number | null;
  /** Текущая неделя, с понедельника по сегодня */
  readonly thisWeek: number;
  readonly zone: VolumeZone | null;
}

export interface MuscleVolumeSummary {
  readonly rows: readonly MuscleVolume[]; // только группы, которые тренировались; порядок MUSCLES
  /** Сколько полных недель усреднено: 0…VOLUME_WEEKS */
  readonly weeks: number;
}

const r1 = (n: number) => Math.round(n * 10) / 10;
const isMuscle = (m: string): m is Muscle => (MUSCLES as readonly string[]).includes(m);

export function volumeZone(sets: number): VolumeZone {
  return sets < VOLUME_RANGE.low ? 'low' : sets > VOLUME_RANGE.high ? 'high' : 'ok';
}

/**
 * Подходы по группам. Подход засчитан, если в нём есть повторы. Усредняем по полным неделям с первой тренировки
 * (не больше VOLUME_WEEKS): новичок со второй недели не получит «мало» из-за пустых недель до регистрации.
 */
export function muscleVolume(logs: readonly MuscleSetLog[], today: IsoDate): MuscleVolumeSummary {
  const thisMonday = weekStart(today);
  const windowStart = addDays(thisMonday, -7 * VOLUME_WEEKS);
  const first = logs.reduce<IsoDate | null>((min, l) => (l.date >= windowStart && (min === null || l.date < min) ? l.date : min), null);
  const weeks = first === null || first >= thisMonday
    ? 0
    : Math.min(VOLUME_WEEKS, Math.round((Date.parse(thisMonday) - Date.parse(weekStart(first))) / (7 * 86_400_000)));
  const fromAvg = addDays(thisMonday, -7 * weeks);

  const past = new Map<Muscle, number>();
  const current = new Map<Muscle, number>();
  for (const log of logs) {
    if (log.date < fromAvg || log.date > today) continue;
    const sets = log.reps.filter((r) => r > 0).length;
    if (!sets) continue;
    const bucket = log.date >= thisMonday ? current : past;
    if (log.muscle) bucket.set(log.muscle, (bucket.get(log.muscle) ?? 0) + sets);
    for (const m of new Set(log.secondary)) {
      if (isMuscle(m) && m !== log.muscle) bucket.set(m, (bucket.get(m) ?? 0) + sets * 0.5);
    }
  }

  const rows = MUSCLES.flatMap((muscle): MuscleVolume[] => {
    const total = past.get(muscle) ?? 0;
    const thisWeek = r1(current.get(muscle) ?? 0);
    if (total === 0 && thisWeek === 0) return [];
    const avg = weeks ? r1(total / weeks) : null;
    return [{ muscle, avg, thisWeek, zone: avg === null ? null : volumeZone(avg) }];
  });
  return { rows, weeks };
}
