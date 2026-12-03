// libs/domain/src/schedule/month-calendar.spec.ts — vitest
import { describe, expect, it } from 'vitest';
import { calendarMonth, kcalStatus, monthLast, shiftMonth } from './month-calendar';

const base = { month: '2026-11', today: '2026-11-20', workouts: [], meals: [], kcalTarget: null };

describe('calendarMonth', () => {
  it('ноябрь 2026 начинается с воскресенья — 6 пустых клеток, 30 дней', () => {
    const m = calendarMonth(base);
    expect(m.leading).toBe(6);
    expect(m.days).toHaveLength(30);
  });

  it('тренировки и разгрузки; обычная в тот же день важнее разгрузки', () => {
    const m = calendarMonth({
      ...base,
      workouts: [
        { date: '2026-11-03', isDeload: false },
        { date: '2026-11-12', isDeload: true },
        { date: '2026-11-05', isDeload: true }, { date: '2026-11-05', isDeload: false },
        { date: '2026-10-31', isDeload: false }, // чужой месяц
      ],
    });
    expect(m.days[2]?.workout).toBe('normal');
    expect(m.days[11]?.workout).toBe('deload');
    expect(m.days[4]?.workout).toBe('normal');
    expect(m.workouts).toBe(3);
  });

  it('ккал: сумма приёмов за день и попадание в норму', () => {
    const m = calendarMonth({
      ...base,
      kcalTarget: 2000,
      meals: [{ date: '2026-11-02', kcal: 900 }, { date: '2026-11-02', kcal: 1150 }, { date: '2026-11-03', kcal: 2500 }],
    });
    expect(m.days[1]).toMatchObject({ kcal: 2050, kcalStatus: 'ok' });
    expect(m.days[2]).toMatchObject({ kcal: 2500, kcalStatus: 'off' });
    expect(m.days[3]).toMatchObject({ kcal: null, kcalStatus: null }); // не записано — не «недобор»
    expect(m.daysInNorm).toBe(1);
  });

  it('сегодня и будущие дни', () => {
    const m = calendarMonth(base);
    expect(m.days[19]?.isToday).toBe(true);
    expect(m.days[20]?.isFuture).toBe(true);
    expect(m.days[18]?.isFuture).toBe(false);
  });
});

describe('kcalStatus', () => {
  it('±10 % — в норме', () => {
    expect(kcalStatus(2200, 2000)).toBe('ok');
    expect(kcalStatus(1800, 2000)).toBe('ok');
    expect(kcalStatus(2201, 2000)).toBe('off');
  });
  it('без нормы — статуса нет', () => expect(kcalStatus(2000, null)).toBeNull());
});

describe('месяцы', () => {
  it('сдвиг через год', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
  });
  it('последний день: февраль високосного года', () => expect(monthLast('2028-02')).toBe('2028-02-29'));
});
