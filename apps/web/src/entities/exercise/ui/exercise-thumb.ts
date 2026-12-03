// apps/web/src/entities/exercise/ui/exercise-thumb.ts — круглая миниатюра упражнения для списков; без фото — первая буква
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { ExerciseMediaStore } from '../model/exercise-media.store';

const SIZES = { sm: 'size-8 text-xs', md: 'size-10 text-sm', lg: 'size-11 text-base' } as const;

@Component({
  selector: 'app-exercise-thumb',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './exercise-thumb.html',
  host: { class: 'contents' },
})
export class ExerciseThumb {
  readonly exerciseId = input.required<string | null>();
  readonly name = input.required<string>();
  readonly size = input<keyof typeof SIZES>('md');

  private readonly media = inject(ExerciseMediaStore);
  /** Картинка не загрузилась (офлайн и не в кэше) — падаем на букву, а не на «битую» иконку */
  protected readonly failed = signal(false);

  protected readonly src = computed(() => {
    const slug = this.media.slug(this.exerciseId());
    return slug && !this.failed() ? `/exercises/thumbs/${slug}.webp` : null;
  });
  protected readonly letter = computed(() => this.name().trim().charAt(0).toUpperCase());
  protected readonly box = computed(() => `${SIZES[this.size()]} shrink-0 rounded-full`);
}
