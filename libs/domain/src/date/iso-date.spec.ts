// libs/domain/src/date/iso-date.spec.ts — vitest: «сегодня» и арифметика дат
import { describe, expect, it } from 'vitest';
import { addDays, addMonths, clampIso, dailyIndex, isIso, todayLocal, weekdayMon0 } from './iso-date';

describe('todayLocal', () => {
  it('отдаёт YYYY-MM-DD', () => expect(todayLocal(new Date(2026, 11, 4, 12))).toBe('2026-12-04'));
  it('берёт дату устройства, а не UTC: ночью не «вчера»', () =>
    expect(todayLocal(new Date(2026, 11, 4, 0, 30))).toBe('2026-12-04'));
});

describe('addDays', () => {
  it('через границу месяца', () => expect(addDays('2026-11-30', 1)).toBe('2026-12-01'));
  it('назад через год', () => expect(addDays('2027-01-01', -1)).toBe('2026-12-31'));
  it('29 февраля високосного', () => expect(addDays('2028-02-28', 1)).toBe('2028-02-29'));
});

describe('addMonths', () => {
  it('обычный месяц', () => expect(addMonths('2026-11-01', 1)).toBe('2026-12-01'));
  it('через год', () => expect(addMonths('2026-12-15', 1)).toBe('2027-01-15'));
  it('31 января → последний день февраля', () => {
    expect(addMonths('2027-01-31', 1)).toBe('2027-02-28');
    expect(addMonths('2028-01-31', 1)).toBe('2028-02-29');
  });
  it('назад', () => expect(addMonths('2026-03-31', -1)).toBe('2026-02-28'));
});

describe('weekdayMon0', () => {
  it('понедельник — 0, воскресенье — 6', () => {
    expect(weekdayMon0('2026-11-30')).toBe(0);
    expect(weekdayMon0('2026-12-06')).toBe(6);
  });
});

describe('isIso', () => {
  it('принимает дату', () => expect(isIso('2026-12-04')).toBe(true));
  it('отвергает другой формат и мусор', () => {
    expect(isIso('04.12.2026')).toBe(false);
    expect(isIso('2026-13-45')).toBe(false);
  });
});

describe('clampIso', () => {
  it('ограничивает снизу и сверху', () => {
    expect(clampIso('2026-01-01', '2026-02-01', null)).toBe('2026-02-01');
    expect(clampIso('2026-12-31', null, '2026-12-04')).toBe('2026-12-04');
    expect(clampIso('2026-06-01', '2026-01-01', '2026-12-31')).toBe('2026-06-01');
  });
});

describe('dailyIndex', () => {
  it('один и тот же день — один индекс', () => expect(dailyIndex('2026-12-12', 20)).toBe(dailyIndex('2026-12-12', 20)));
  it('назавтра — следующий по кругу', () =>
    expect(dailyIndex('2026-12-13', 20)).toBe((dailyIndex('2026-12-12', 20) + 1) % 20));
  it('всегда в пределах списка, и до 1970 тоже', () => {
    for (const d of ['1969-12-31', '2026-02-28', '2030-07-01']) {
      const i = dailyIndex(d, 7);
      expect(i).toBeGreaterThanOrEqual(0);
      expect(i).toBeLessThan(7);
    }
  });
  it('пустой список — 0, без NaN', () => expect(dailyIndex('2026-12-12', 0)).toBe(0));
});
