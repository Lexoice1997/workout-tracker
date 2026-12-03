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
  template: `
    <div class="relative aspect-[3/2] w-full overflow-hidden rounded-3xl bg-white" [class.paused]="paused()">
      @if (videoUrl(); as src) {
        <!-- playsinline: iOS/Telegram не разворачивает на весь экран; muted — иначе автозапуск запрещён -->
        <video [src]="src" class="size-full object-cover" autoplay muted loop playsinline preload="metadata" [attr.aria-label]="alt()"></video>
      } @else if (slug(); as s) {
        <img [src]="frame(s, 0)" [alt]="alt()" class="absolute inset-0 size-full object-contain" decoding="async" fetchpriority="high" />
        <img [src]="frame(s, 1)" alt="" aria-hidden="true" class="frame-end absolute inset-0 size-full object-contain opacity-0" decoding="async"
             [style.opacity]="stopped() ? (showEnd() ? 1 : 0) : null" [style.animation]="stopped() ? 'none' : null" />
        <button type="button" class="absolute right-3 top-3 flex size-11 items-center justify-center rounded-full bg-black/45 text-white"
                [attr.aria-label]="(paused() ? 'exercise.play' : 'exercise.pause') | t" [attr.aria-pressed]="paused()" (click)="toggle()">
          @if (paused()) {
            <svg viewBox="0 0 24 24" class="size-5" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>
          } @else {
            <svg viewBox="0 0 24 24" class="size-5" fill="currentColor" aria-hidden="true"><path d="M7 5h4v14H7zM13 5h4v14h-4z" /></svg>
          }
        </button>
      } @else {
        <div class="flex size-full items-center justify-center bg-surface-2 text-muted">
          <svg viewBox="0 0 24 24" class="size-14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true">
            <path d="M3 9v6M6 6v12M18 6v12M21 9v6M6 12h12" />
          </svg>
        </div>
      }
    </div>
  `,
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
