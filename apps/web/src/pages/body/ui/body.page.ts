// apps/web/src/pages/body/ui/body.page.ts — замеры: последний, динамика, форма, история
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import type { BodyField, FieldChange, GapTrend } from '@tracker/domain';
import { BodyMetricRepository, SupabaseBodyMetricRepository, type BodyMetric } from '@web/entities/body-metric';
import { MealRepository, SupabaseMealRepository } from '@web/entities/meal';
import { BodyMetricForm } from '@web/features/log-body-metric';
import { LOCALE, TPipe, t, type TKey } from '@web/shared/i18n';
import { formatKg } from '@web/shared/lib/format';
import { UiButton } from '@web/shared/ui';
import { BodyStore } from '../model/body.store';
import { WeightKcalChart } from './weight-kcal-chart';

const DAY_MONTH = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'long', timeZone: 'UTC' });
const FULL = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const utc = (d: string) => new Date(`${d}T00:00:00Z`);

const UNIT: Record<BodyField, TKey> = { weightKg: 'common.kg', waistCm: 'body.cm', chestCm: 'body.cm', bicepsRCm: 'body.cm', bicepsLCm: 'body.cm' };
const signed = (n: number) => (n > 0 ? '+' : n < 0 ? '−' : '±') + formatKg(Math.abs(n));
const v = (n: number | null) => (n === null ? '—' : formatKg(n));

@Component({
  selector: 'app-body-page',
  imports: [BodyMetricForm, TPipe, UiButton, WeightKcalChart],
  providers: [
    BodyStore,
    { provide: BodyMetricRepository, useClass: SupabaseBodyMetricRepository },
    { provide: MealRepository, useClass: SupabaseMealRepository }, // калории для графика
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './body.page.html',
})
export class BodyPage {
  protected readonly store = inject(BodyStore);
  protected readonly kg = formatKg;
  protected readonly signed = signed;
  protected readonly unit = UNIT;
  protected readonly label: Record<BodyField, TKey> = {
    weightKg: 'body.fields.weightKg', waistCm: 'body.fields.waistCm', chestCm: 'body.fields.chestCm',
    bicepsRCm: 'body.fields.bicepsRCm', bicepsLCm: 'body.fields.bicepsLCm',
  };

  protected dayMonth(d: string): string {
    return DAY_MONTH.format(utc(d));
  }

  protected full(d: string): string {
    return FULL.format(utc(d)).replace(' г.', '');
  }

  protected deltaClass(f: FieldChange): string {
    switch (f.verdict) {
      case 'better': return 'text-green-700';
      case 'worse': return 'text-red-700';
      default: return 'text-stone-500';
    }
  }

  protected gapText(g: GapTrend): string {
    if (g.delta === null || g.since === null) return t('body.gapFirst');
    const date = this.dayMonth(g.since);
    if (g.delta > 0) return t('body.gapGrew', { cm: formatKg(g.delta), date });
    if (g.delta < 0) return t('body.gapShrank', { cm: formatKg(-g.delta), date });
    return t('body.gapSame', { date });
  }

  /** «95 кг · живот 104 · грудь 108 · бицепс 42 / 41» — пустые поля пропускаем */
  protected line(m: BodyMetric): string {
    const parts = [
      m.weightKg === null ? null : t('body.line.weight', { value: formatKg(m.weightKg) }),
      m.waistCm === null ? null : t('body.line.waist', { value: formatKg(m.waistCm) }),
      m.chestCm === null ? null : t('body.line.chest', { value: formatKg(m.chestCm) }),
      m.bicepsRCm === null && m.bicepsLCm === null ? null : t('body.line.biceps', { right: v(m.bicepsRCm), left: v(m.bicepsLCm) }),
    ];
    return parts.filter((p) => p !== null).join(' · ');
  }
}
