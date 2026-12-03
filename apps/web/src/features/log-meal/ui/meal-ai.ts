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

@Component({
  selector: 'app-meal-ai',
  imports: [TPipe, UiButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './meal-ai.html',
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
