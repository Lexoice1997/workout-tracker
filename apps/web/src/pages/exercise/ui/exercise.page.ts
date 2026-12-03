// apps/web/src/pages/exercise/ui/exercise.page.ts — экран упражнения: медиа, мышцы, график и рекорды, история, техника + YouTube
import { ChangeDetectionStrategy, Component, computed, effect, inject, input } from '@angular/core';
import type { SeriesMetric } from '@tracker/domain';
import { ExerciseRepository, SupabaseExerciseRepository, type BodyPart } from '@web/entities/exercise';
import { lang, TPipe, t, type TKey } from '@web/shared/i18n';
import { formatDateLabel, formatInt, formatKg, formatSets } from '@web/shared/lib/format';
import { openExternalLink } from '@web/shared/lib/telegram';
import { ExerciseStore, type ExerciseTab, type Period } from '../model/exercise.store';
import { ExerciseChart } from './exercise-chart';
import { ExerciseMedia } from './exercise-media';
import { MuscleMap } from './muscle-map';

const TABS: readonly { readonly id: ExerciseTab; readonly key: TKey }[] = [
  { id: 'summary', key: 'exercise.tabs.summary' },
  { id: 'history', key: 'exercise.tabs.history' },
  { id: 'howTo', key: 'exercise.tabs.howTo' },
];
const PERIODS: readonly Period[] = ['m3', 'm6', 'y1', 'all'];

@Component({
  selector: 'app-exercise-page',
  imports: [ExerciseChart, ExerciseMedia, MuscleMap, TPipe],
  providers: [ExerciseStore, { provide: ExerciseRepository, useClass: SupabaseExerciseRepository }],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './exercise.page.html',
})
export class ExercisePage {
  /** :id из роута (withComponentInputBinding) */
  readonly id = input.required<string>();

  protected readonly store = inject(ExerciseStore);

  protected readonly tabs = TABS;
  protected readonly periods = PERIODS;
  protected readonly kg = formatKg;
  protected readonly int = formatInt;
  protected readonly date = formatDateLabel;
  protected readonly sets = formatSets;

  constructor() {
    // id меняется без пересоздания страницы (переход с упражнения на упражнение) — грузим заново
    effect(() => this.store.load(this.id()));
  }

  protected readonly unit = computed(() => (this.store.activeMetric() === 'reps' ? t('exercise.reps') : t('common.kg')));

  /** Подобранное видео (оно русскоязычное — для en даём поиск на английском), иначе поиск на языке интерфейса */
  protected readonly youtubeUrl = computed(() => {
    const ex = this.store.detail();
    if (!ex) return 'https://www.youtube.com';
    if (ex.youtubeId && lang !== 'en') return `https://www.youtube.com/watch?v=${encodeURIComponent(ex.youtubeId)}`;
    return `https://www.youtube.com/results?search_query=${encodeURIComponent(`${ex.name} ${t('exercise.youtubeQuery')}`)}`;
  });

  protected openYoutube(e: MouseEvent): void {
    e.preventDefault(); // в Mini App обычная ссылка открылась бы поверх приложения
    openExternalLink(this.youtubeUrl());
  }

  protected readonly musclesLabel = computed(() => {
    const ex = this.store.detail();
    if (!ex) return '';
    const parts = [ex.muscle ? `${t('exercise.primary')}: ${this.muscle(ex.muscle)}` : '', ex.secondary.length ? `${t('exercise.secondary')}: ${this.muscles(ex.secondary)}` : ''];
    return parts.filter(Boolean).join('. ');
  });

  protected muscle(m: BodyPart): string {
    return t(`exercise.muscles.${m}`);
  }

  protected muscles(list: readonly BodyPart[]): string {
    return list.map((m) => this.muscle(m)).join(', ');
  }

  protected equipment(e: string): string {
    return t(`picker.equipment.${e}` as TKey);
  }

  protected metricLabel(m: SeriesMetric): string {
    return t(`exercise.metrics.${m}`);
  }

  protected periodLabel(p: Period): string {
    return t(`exercise.periods.${p}`);
  }
}
