// apps/web/src/shared/ui/date-picker/month-grid.ts — сетка месяца для календаря: нужна только date-picker'у
import { addDays, addMonths, weekdayMon0, type IsoDate } from '@tracker/domain';

export interface YearMonth {
  readonly y: number;
  readonly m: number; // 1–12
}

export const ymOf = (iso: IsoDate): YearMonth => ({ y: Number(iso.slice(0, 4)), m: Number(iso.slice(5, 7)) });
export const firstOfMonth = ({ y, m }: YearMonth): IsoDate => `${y}-${String(m).padStart(2, '0')}-01`;
export const lastOfMonth = (ym: YearMonth): IsoDate => addDays(addMonths(firstOfMonth(ym), 1), -1);
export const shiftYm = (ym: YearMonth, n: number): YearMonth => ymOf(addMonths(firstOfMonth(ym), n));

/** Недели месяца с понедельника; null — пустая клетка до 1-го и после последнего числа */
export function monthWeeks(ym: YearMonth): (IsoDate | null)[][] {
  const first = firstOfMonth(ym);
  const days = Number(lastOfMonth(ym).slice(8, 10));
  const cells: (IsoDate | null)[] = [
    ...Array.from({ length: weekdayMon0(first) }, () => null),
    ...Array.from({ length: days }, (_, i) => addDays(first, i)),
  ];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));
}
