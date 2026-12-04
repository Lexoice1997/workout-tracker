// apps/web/src/pages/progress/ui/muscle-volume.ts — объём по мышцам: подходы в неделю против ориентира 10–20.
// Только показ: цифры считает muscleVolume() в libs/domain, сюда приходит готовая сводка.
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { VOLUME_RANGE, type MuscleVolume, type MuscleVolumeSummary, type VolumeZone } from '@tracker/domain';
import { LOCALE, TPipe, t } from '@web/shared/i18n';

const NUM = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 1 });
/** Шкала полосы: верх ориентира + запас, чтобы «много» было видно, а не упиралось в край */
const SCALE = VOLUME_RANGE.high * 1.25;

interface RowVm {
  readonly muscle: string;
  readonly avg: string;
  readonly thisWeek: string;
  readonly hasWeek: boolean; // «эта неделя: 0» в каждой строке — шум
  readonly width: number; // % шкалы
  readonly zoneText: string;
  readonly zoneCls: string;
  readonly barCls: string;
  readonly label: string;
}

const ZONE_CLS: Readonly<Record<VolumeZone, string>> = { low: 'text-warm-text', ok: 'text-good-label', high: 'text-warm-text' };

@Component({
  selector: 'app-muscle-volume',
  imports: [TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './muscle-volume.html',
})
export class MuscleVolumeCard {
  readonly summary = input.required<MuscleVolumeSummary>();

  /** Полоса ориентира 10–20 на шкале, % */
  protected readonly band = { left: (VOLUME_RANGE.low / SCALE) * 100, width: ((VOLUME_RANGE.high - VOLUME_RANGE.low) / SCALE) * 100 };

  protected readonly rows = computed<readonly RowVm[]>(() => this.summary().rows.map((r) => this.row(r)));

  private row(r: MuscleVolume): RowVm {
    const muscle = t(`exercise.muscles.${r.muscle}`);
    const avg = r.avg === null ? '—' : NUM.format(r.avg);
    const thisWeek = NUM.format(r.thisWeek);
    const zoneText = r.zone === null ? '' : t(`muscleVolume.zone.${r.zone}`);
    return {
      muscle,
      avg,
      thisWeek,
      hasWeek: r.thisWeek > 0,
      width: Math.min(100, ((r.avg ?? 0) / SCALE) * 100),
      zoneText,
      zoneCls: r.zone === null ? 'text-muted' : ZONE_CLS[r.zone],
      barCls: r.zone === 'ok' ? 'bg-accent' : 'bg-warm',
      label: r.avg === null
        ? t('muscleVolume.rowLabelNew', { muscle, week: thisWeek })
        : t('muscleVolume.rowLabel', { muscle, avg, zone: zoneText, week: thisWeek }),
    };
  }
}
