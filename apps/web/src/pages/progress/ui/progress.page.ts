// apps/web/src/pages/progress/ui/progress.page.ts — цели и темп по e1RM, объём по мышцам
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { GoalRepository, SupabaseGoalRepository } from '@web/entities/goal';
import { GoalForm } from '@web/features/edit-goal';
import { GoalChart } from '@web/widgets/goal-chart';
import type { GoalInput } from '@web/entities/goal';
import { LOCALE, TPipe, t } from '@web/shared/i18n';
import { formatKg, formatReps } from '@web/shared/lib/format';
import { UiButton } from '@web/shared/ui';
import { ProgressStore, type GoalCardVm } from '../model/progress.store';
import { MuscleVolumeCard } from './muscle-volume';

const DEADLINE = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const DAY_MONTH = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'long', timeZone: 'UTC' });
const SHORT = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const MONTH = new Intl.DateTimeFormat(LOCALE, { month: 'long', year: 'numeric', timeZone: 'UTC' });
const pace = (kg: number) => (kg >= 0 ? '+' : '−') + formatKg(Math.abs(Number(kg.toFixed(1))));

@Component({
  selector: 'app-progress-page',
  imports: [GoalChart, GoalForm, MuscleVolumeCard, TPipe, UiButton],
  providers: [ProgressStore, { provide: GoalRepository, useClass: SupabaseGoalRepository }],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './progress.page.html',
})
export class ProgressPage {
  protected readonly store = inject(ProgressStore);
  protected readonly kg = formatKg;
  protected readonly reps = formatReps;

  protected readonly pace = pace;

  /** «24 мая», год — только если не текущий */
  protected shortDate(date: string): string {
    const d = new Date(`${date}T00:00:00Z`);
    return date.slice(0, 4) === this.store.today().slice(0, 4) ? DAY_MONTH.format(d) : SHORT.format(d).replace(' г.', '');
  }

  /** Цель с одной поменянной частью — для кнопок баннера */
  protected revised(card: GoalCardVm, patch: Partial<Pick<GoalInput, 'deadline' | 'targetKg'>>): GoalInput {
    const g = card.item.goal;
    return { id: card.item.id, exerciseId: g.exerciseId, targetKg: g.targetKg, targetReps: g.targetReps, deadline: g.deadline, ...patch };
  }

  protected deadline(date: string): string {
    return DEADLINE.format(new Date(`${date}T00:00:00Z`)).replace(' г.', '');
  }

  protected paceText({ forecast: f, weeksOfData, latest }: GoalCardVm): string {
    const need = pace(f.requiredPerWeek);
    switch (f.status) {
      case 'reached':
        return t('progress.pace.reached');
      case 'on-track':
        return t('progress.pace.onTrack', { need, actual: pace(f.actualPerWeek ?? 0) });
      case 'behind': {
        const eta = f.etaWeeks === null ? null : new Date(Date.parse(this.store.today()) + f.etaWeeks * 7 * 86_400_000);
        const actual = pace(f.actualPerWeek ?? 0);
        return eta
          ? t('progress.pace.behindEta', { need, actual, month: MONTH.format(eta).replace(' г.', '') })
          : t('progress.pace.behind', { need, actual });
      }
      default: {
        if (!latest) return t('progress.pace.noLogs');
        const left = Math.max(1, 3 - weeksOfData);
        return t('progress.pace.soon', { need, n: left });
      }
    }
  }

  protected paceClass(card: GoalCardVm): string {
    switch (card.forecast.status) {
      case 'on-track':
      case 'reached':
        return 'text-good-label';
      case 'behind':
        return 'text-warm-text';
      default:
        return 'text-muted';
    }
  }
}
