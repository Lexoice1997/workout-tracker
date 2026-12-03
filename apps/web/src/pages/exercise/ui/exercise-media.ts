// apps/web/src/pages/exercise/ui/exercise-media.ts — медиа упражнения: свой ролик, иначе два кадра (старт/финиш) со сменой —
// выглядит как анимация, весит ~40 КБ. Без медиа (своё упражнение) — заглушка со снарядом.
import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { TPipe, t } from '@web/shared/i18n';

/** Пользователь просил меньше движения — кадры не меняем сами, только по кнопке */
const reducedMotion = (): boolean => {
  try {
    return matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
};

@Component({
  selector: 'app-exercise-media',
  imports: [TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    /* 0–40% старт, 50–90% финиш: кадр «держится», переход мягкий */
    @keyframes swap { 0%, 40% { opacity: 0; } 50%, 90% { opacity: 1; } 100% { opacity: 0; } }
    .frame-end { animation: swap 2.6s ease-in-out infinite; }
    .paused .frame-end { animation-play-state: paused; }
  `,
  templateUrl: './exercise-media.html',
})
export class ExerciseMedia {
  readonly name = input.required<string>();
  readonly slug = input<string | null>(null);
  readonly videoUrl = input<string | null>(null);

  /** Пауза: анимация стоит; при reduced motion стартуем на паузе и листаем кадры кнопкой */
  protected readonly paused = signal(reducedMotion());
  private readonly reduced = reducedMotion();
  protected readonly showEnd = signal(false);
  /** reduced motion: CSS-анимации нет, кадр выбирает кнопка */
  protected readonly stopped = computed(() => this.reduced);
  protected readonly alt = computed(() => t('exercise.mediaAlt', { name: this.name() }));

  protected frame(slug: string, i: 0 | 1): string {
    return `/exercises/${slug}-${i}.webp`;
  }

  protected toggle(): void {
    if (this.reduced) this.showEnd.update((v) => !v);
    else this.paused.update((v) => !v);
  }
}
