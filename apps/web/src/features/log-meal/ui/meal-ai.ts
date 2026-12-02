// apps/web/src/features/log-meal/ui/meal-ai.ts — приём пищи через ИИ: фото тарелки или текст «200 г плова, чай».
// Результат — черновик: дальше обычная форма, где граммы правятся и КБЖУ пересчитывается без ИИ.
import { ChangeDetectionStrategy, Component, computed, inject, input, type OnInit, output, signal } from '@angular/core';
import { EstimateError, MealEstimator, type EstimateRequest, type MealDraft } from '@web/entities/meal';
import { TPipe, t } from '@web/shared/i18n';
import { compressImage, type CompressedImage } from '@web/shared/lib/image';
import { UiButton } from '@web/shared/ui';

export type MealAiMode = 'photo' | 'text';

export interface MealAiResult {
  readonly draft: MealDraft;
  readonly confidence: 'low' | 'medium' | 'high';
  readonly remaining: number | null; // попыток этого вида на сегодня; null — без лимита
  readonly mode: MealAiMode;
}

const MAX_TEXT = 1000;
const MAX_COMMENT = 300;
const INPUT =
  'w-full rounded-xl border border-stone-300 bg-surface px-3 text-base outline-none focus:border-accent focus:ring-2 focus:ring-accent/30';

@Component({
  selector: 'app-meal-ai',
  imports: [TPipe, UiButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form class="flex flex-col gap-3.5" (submit)="$event.preventDefault(); submit()">
      <div class="grid grid-cols-2 gap-1 rounded-full bg-surface-2 p-1" role="radiogroup" [attr.aria-label]="'mealAi.how' | t">
        <button type="button" role="radio" [attr.aria-checked]="mode() === 'photo'" (click)="setMode('photo')"
                class="h-10 rounded-full text-sm font-extrabold text-muted aria-checked:bg-surface aria-checked:text-ink aria-checked:shadow-sm">
          {{ 'mealAi.photo' | t }}
        </button>
        <button type="button" role="radio" [attr.aria-checked]="mode() === 'text'" (click)="setMode('text')"
                class="h-10 rounded-full text-sm font-extrabold text-muted aria-checked:bg-surface aria-checked:text-ink aria-checked:shadow-sm">
          {{ 'mealAi.text' | t }}
        </button>
      </div>

      @if (mode() === 'photo') {
        <label class="relative flex min-h-40 cursor-pointer flex-col items-center justify-center gap-2 overflow-hidden rounded-[18px] border-2 border-dashed border-track text-center
                      focus-within:border-accent">
          <!-- без capture: телефон сам предложит камеру или галерею -->
          <input type="file" accept="image/*" class="sr-only" (change)="pick($any($event.target))" [disabled]="pending()" />
          @if (photo(); as p) {
            <img [src]="p.dataUrl" [alt]="'mealAi.preview' | t" class="max-h-64 w-full object-cover" />
            <span class="absolute bottom-2 rounded-full bg-scrim px-3 py-1 text-xs font-bold text-white">{{ 'mealAi.retake' | t }}</span>
          } @else {
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true" class="text-accent-text">
              <path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" />
            </svg>
            <span class="text-[15px] font-extrabold">{{ 'mealAi.takePhoto' | t }}</span>
            <span class="px-4 text-xs font-semibold text-muted">{{ 'mealAi.photoTip' | t }}</span>
          }
        </label>
        <label class="flex flex-col gap-1.5">
          <span class="text-[13px] text-muted">{{ 'mealAi.comment' | t }}</span>
          <input type="text" [maxLength]="maxComment" [placeholder]="'mealAi.commentPlaceholder' | t" [value]="comment()"
                 (input)="comment.set($any($event.target).value)" class="${INPUT} h-11" />
        </label>
      } @else {
        <label class="flex flex-col gap-1.5">
          <span class="text-[13px] text-muted">{{ 'mealAi.textLabel' | t }}</span>
          <textarea rows="4" [maxLength]="maxText" [placeholder]="'mealAi.textPlaceholder' | t" [value]="text()"
                    (input)="text.set($any($event.target).value)" class="${INPUT} resize-none py-3"></textarea>
        </label>
        <p class="-mt-1.5 text-[13px] text-muted">{{ 'mealAi.textTip' | t }}</p>
      }

      @if (error(); as e) { <p role="alert" class="text-sm text-red-600">{{ e }}</p> }

      <button uiButton type="submit" [disabled]="!ready() || pending()">
        @if (pending()) {
          <span class="size-4 animate-spin rounded-full border-2 border-on-accent/40 border-t-on-accent" aria-hidden="true"></span>
        }
        {{ pending() ? ('mealAi.counting' | t) : ('mealAi.count' | t) }}
      </button>
      <p class="text-xs text-muted">{{ 'mealAi.disclaimer' | t }}</p>
    </form>
  `,
})
export class MealAi implements OnInit {
  private readonly estimator = inject(MealEstimator);

  readonly initialMode = input<MealAiMode>('photo');
  /** Фото уже выбрано (из меню шторки): сразу показываем превью */
  readonly initialFile = input<File | null>(null);
  readonly estimated = output<MealAiResult>();

  protected readonly maxText = MAX_TEXT;
  protected readonly maxComment = MAX_COMMENT;
  protected readonly mode = signal<MealAiMode>('photo');
  protected readonly photo = signal<CompressedImage | null>(null);
  protected readonly comment = signal('');
  protected readonly text = signal('');
  protected readonly pending = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly ready = computed(() => (this.mode() === 'photo' ? this.photo() !== null : this.text().trim().length >= 2));

  ngOnInit(): void {
    this.mode.set(this.initialMode());
    const file = this.initialFile();
    if (file) void this.load(file);
  }

  protected setMode(mode: MealAiMode): void {
    this.mode.set(mode);
    this.error.set(null);
  }

  protected async pick(el: HTMLInputElement): Promise<void> {
    const file = el.files?.[0];
    el.value = ''; // то же фото ещё раз — снова сработает change
    if (file) await this.load(file);
  }

  private async load(file: File): Promise<void> {
    this.error.set(null);
    try {
      this.photo.set(await compressImage(file));
    } catch {
      this.error.set(t('mealAi.badPhoto')); // HEIC на старом Android и т. п.
    }
  }

  protected async submit(): Promise<void> {
    if (!this.ready() || this.pending()) return; // двойной тап
    const mode = this.mode();
    const photo = this.photo();
    const req: EstimateRequest = mode === 'photo' && photo
      ? { mode: 'photo', image: photo.base64, mediaType: photo.mediaType, comment: this.comment().trim() || undefined }
      : { mode: 'text', text: this.text().trim() };

    this.pending.set(true);
    this.error.set(null);
    try {
      const e = await this.estimator.estimate(req);
      if (!e.isFood || e.items.length === 0) {
        this.error.set(t(mode === 'photo' ? 'mealAi.notFoodPhoto' : 'mealAi.notFoodText'));
        return;
      }
      this.estimated.emit({
        draft: { title: e.title, items: e.items, source: mode === 'photo' ? 'photo' : 'manual', note: e.notes || null },
        confidence: e.confidence,
        remaining: e.remaining,
        mode,
      });
    } catch (e) {
      this.error.set(errorText(e, mode));
    } finally {
      this.pending.set(false);
    }
  }
}

function errorText(e: unknown, mode: MealAiMode): string {
  if (!(e instanceof EstimateError)) return t('mealAi.failed');
  switch (e.code) {
    case 'limit':
      return mode === 'photo' ? t('mealAi.limitPhoto', { n: e.limit ?? 0 }) : t('mealAi.limitText', { n: e.limit ?? 0 });
    case 'refusal':
      return t('mealAi.refused');
    case 'too_large':
      return t('mealAi.badPhoto');
    case 'auth':
      return t('mealAi.auth');
    case 'network':
      return t('mealAi.offline');
    default:
      return t('mealAi.failed');
  }
}
