// apps/web/src/pages/workout/ui/workout-review.ts — разбор после «Завершить»: рекорды и что делать в следующий раз.
// Чистая математика из @tracker/domain (workoutReview), без ИИ — бесплатно и мгновенно.
import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import type { ReviewTip, WorkoutReview } from '@tracker/domain';
import { LOCALE, TPipe, t } from '@web/shared/i18n';
import { formatKg } from '@web/shared/lib/format';

const lowerFirst = (s: string) => (/^\p{Lu}{2}/u.test(s) ? s : s.charAt(0).toLocaleLowerCase(LOCALE) + s.slice(1));

type Tone = 'good' | 'warn' | 'info';

@Component({
  selector: 'app-workout-review',
  imports: [TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let r = review();
    <div class="grid grid-cols-3 gap-2">
      <div class="flex flex-col gap-0.5 rounded-[18px] bg-surface px-3 py-3">
        <span class="text-[11px] font-extrabold uppercase tracking-[0.06em] text-muted">{{ 'review.sets' | t }}</span>
        <span class="font-display text-lg font-bold">{{ r.setsDone }}</span>
      </div>
      <div class="flex flex-col gap-0.5 rounded-[18px] bg-surface px-3 py-3">
        <span class="text-[11px] font-extrabold uppercase tracking-[0.06em] text-muted">{{ 'review.volume' | t }}</span>
        <span class="font-display text-lg font-bold">{{ kg(r.volumeKg) }}</span>
      </div>
      <div class="flex flex-col gap-0.5 rounded-[18px] px-3 py-3" [class]="r.prCount ? 'bg-good-bg' : 'bg-surface'">
        <span class="text-[11px] font-extrabold uppercase tracking-[0.06em] text-muted">{{ 'review.records' | t }}</span>
        <span class="font-display text-lg font-bold">{{ r.prCount }}</span>
      </div>
    </div>

    <ul class="flex flex-col gap-2" [attr.aria-label]="'review.tipsLabel' | t">
      @for (tip of r.tips; track $index) {
        <li class="flex items-start gap-3 rounded-[18px] bg-surface p-3.5">
          <span class="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-extrabold" aria-hidden="true"
                [class]="toneClass(tone(tip))">{{ icon(tip) }}</span>
          <span class="text-[15px] font-semibold leading-snug">{{ text(tip) }}</span>
        </li>
      } @empty {
        <li class="rounded-[18px] bg-surface p-3.5 text-[15px] font-semibold">{{ 'review.steady' | t }}</li>
      }
    </ul>

    <button type="button" class="h-14 rounded-[18px] bg-accent text-base font-extrabold text-on-accent" (click)="done.emit()">{{ 'review.done' | t }}</button>
  `,
  host: { class: 'flex flex-col gap-3' },
})
export class WorkoutReviewView {
  readonly review = input.required<WorkoutReview>();
  readonly done = output<void>();

  protected readonly kg = (n: number) => `${formatKg(n)} ${t('common.kg')}`;

  protected tone(tip: ReviewTip): Tone {
    switch (tip.kind) {
      case 'pr':
      case 'add-weight':
      case 'add-reps':
        return 'good';
      case 'too-heavy':
      case 'skipped':
        return 'warn';
      case 'volume':
        return tip.deltaPct > 0 ? 'good' : 'warn';
      default:
        return 'info';
    }
  }

  protected toneClass(tone: Tone): string {
    return tone === 'good' ? 'bg-good-bg text-good-label' : tone === 'warn' ? 'bg-warm-soft text-warm' : 'bg-soft text-accent-text';
  }

  protected icon(tip: ReviewTip): string {
    switch (tip.kind) {
      case 'pr': return '★';
      case 'add-weight':
      case 'add-reps': return '↑';
      case 'too-heavy': return '!';
      case 'volume': return tip.deltaPct > 0 ? '↗' : '↘';
      case 'skipped': return '–';
      default: return 'i';
    }
  }

  protected text(tip: ReviewTip): string {
    switch (tip.kind) {
      case 'pr':
        return t('review.pr', { name: tip.exercise, e1rm: formatKg(tip.e1rm), prev: formatKg(tip.prev) });
      case 'add-weight':
        return t('review.addWeight', { name: lowerFirst(tip.exercise), kg: formatKg(tip.nextKg) });
      case 'add-reps':
        return t('review.addReps', { name: lowerFirst(tip.exercise) });
      case 'too-heavy':
        return t('review.tooHeavy', { name: lowerFirst(tip.exercise), kg: formatKg(tip.weightKg), reps: tip.repMin });
      case 'volume':
        return tip.deltaPct > 0 ? t('review.volumeUp', { n: tip.deltaPct }) : t('review.volumeDown', { n: Math.abs(tip.deltaPct) });
      case 'skipped':
        return t('review.skipped', { n: tip.count });
      case 'deload':
        return t('review.deload');
    }
  }
}
