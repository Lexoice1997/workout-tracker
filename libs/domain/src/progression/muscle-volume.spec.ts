// libs/domain/src/progression/muscle-volume.spec.ts — vitest: рабочие подходы в неделю на мышечную группу
import { describe, expect, it } from 'vitest';
import { muscleVolume, volumeZone, type MuscleSetLog } from './muscle-volume';

const TODAY = '2026-12-03'; // четверг; неделя с 2026-11-30, полные недели — 02.11…29.11
const log = (date: string, muscle: MuscleSetLog['muscle'], reps: number[], secondary: string[] = []): MuscleSetLog =>
  ({ date, muscle, secondary, reps });

describe('muscleVolume', () => {
  it('основная мышца — подход за подход, средний по 4 полным неделям', () => {
    const logs = [2, 9, 16, 23].map((d) => log(`2026-11-${String(d).padStart(2, '0')}`, 'chest', [10, 10, 10]));
    const { rows, weeks } = muscleVolume(logs, TODAY);
    expect(weeks).toBe(4);
    expect(rows).toEqual([{ muscle: 'chest', avg: 3, thisWeek: 0, zone: 'low' }]);
  });

  it('вспомогательная мышца — половина подхода', () => {
    const { rows } = muscleVolume([log('2026-11-02', 'chest', [10, 10, 10, 10], ['triceps', 'shoulders'])], TODAY);
    expect(rows.map((r) => [r.muscle, r.avg])).toEqual([['chest', 1], ['shoulders', 0.5], ['triceps', 0.5]]);
  });

  it('подход без повторов не считается', () => {
    const { rows } = muscleVolume([log('2026-11-02', 'back', [10, 0, 0])], TODAY);
    expect(rows[0]?.avg).toBe(0.3); // 1 подход / 4 недели (округление до 0,1)
  });

  it('текущая неделя — отдельно и в среднее не входит', () => {
    const { rows } = muscleVolume([log('2026-11-23', 'quads', [8, 8]), log('2026-12-01', 'quads', [8, 8, 8])], TODAY);
    expect(rows[0]).toMatchObject({ thisWeek: 3 });
    expect(rows[0]?.avg).toBe(2); // одна полная неделя с первой тренировки
  });

  it('новичок: усредняем только недели с первой тренировки', () => {
    const logs = [log('2026-11-17', 'back', Array(12).fill(10)), log('2026-11-24', 'back', Array(12).fill(10))];
    const { rows, weeks } = muscleVolume(logs, TODAY);
    expect(weeks).toBe(2);
    expect(rows[0]).toMatchObject({ avg: 12, zone: 'ok' });
  });

  it('только эта неделя — среднего ещё нет', () => {
    const { rows, weeks } = muscleVolume([log('2026-12-01', 'chest', [10, 10])], TODAY);
    expect(weeks).toBe(0);
    expect(rows[0]).toEqual({ muscle: 'chest', avg: null, thisWeek: 2, zone: null });
  });

  it('старше 4 недель и чужие группы (ягодицы) не считаются', () => {
    const { rows } = muscleVolume([log('2026-10-26', 'chest', [10]), log('2026-11-10', null, [10, 10], ['glutes'])], TODAY);
    expect(rows).toEqual([]);
  });

  it('группы — в порядке MUSCLES', () => {
    const { rows } = muscleVolume([log('2026-11-10', 'calves', [10]), log('2026-11-10', 'chest', [10])], TODAY);
    expect(rows.map((r) => r.muscle)).toEqual(['chest', 'calves']);
  });
});

describe('volumeZone', () => {
  it('меньше 10 — мало, 10–20 — норма, больше 20 — много', () => {
    expect([9.9, 10, 20, 20.5].map(volumeZone)).toEqual(['low', 'ok', 'ok', 'high']);
  });
});
