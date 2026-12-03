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

const LABEL = 'text-[11px] font-extrabold uppercase tracking-[0.06em] text-muted';
const CHIP = 'h-11 shrink-0 rounded-full px-4 text-sm font-bold';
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
  template: `
    <div class="mx-auto flex max-w-xl flex-col gap-4">
      <!-- «Назад» даёт шелл (в Telegram — системная кнопка) -->
      <h1 class="font-display text-2xl font-bold leading-tight">{{ store.detail()?.name ?? ('titles.exercise' | t) }}</h1>

      @switch (store.status()) {
        @case ('loading') {
          <div class="aspect-[3/2] w-full animate-pulse rounded-3xl bg-surface" role="status" [attr.aria-label]="'common.loading' | t"></div>
          <div class="h-40 animate-pulse rounded-3xl bg-surface"></div>
        }
        @case ('error') {
          <p role="alert" class="text-sm text-red-600">{{ store.error() }}</p>
          <button type="button" class="h-11 self-start rounded-[14px] bg-surface px-4 font-bold" (click)="store.load(id())">{{ 'common.retry' | t }}</button>
        }
        @case ('not-found') {
          <p role="alert" class="rounded-3xl bg-surface p-5 text-sm text-muted">{{ 'exercise.notFound' | t }}</p>
        }
        @case ('ready') {
          @if (store.detail(); as ex) {
          <app-exercise-media [name]="ex.name" [slug]="ex.mediaSlug" [videoUrl]="ex.videoUrl" />

          <!-- мышцы -->
          <section class="flex items-center gap-3 rounded-3xl bg-surface p-4">
            <app-muscle-map class="shrink-0" [primary]="ex.muscle ?? null" [secondary]="ex.secondary" [label]="musclesLabel()" />
            <div class="flex min-w-0 flex-col gap-2">
            @if (ex.muscle; as m) {
              <p class="text-sm"><span class="text-muted">{{ 'exercise.primary' | t }}:&nbsp;</span><span class="font-bold">{{ muscle(m) }}</span></p>
            }
            @if (ex.secondary.length) {
              <p class="text-sm"><span class="text-muted">{{ 'exercise.secondary' | t }}:&nbsp;</span>{{ muscles(ex.secondary) }}</p>
            }
            <p class="text-sm"><span class="text-muted">{{ 'picker.equipmentLabel' | t }}:&nbsp;</span>{{ equipment(ex.equipment) }}</p>
            </div>
          </section>

          <div role="tablist" class="flex gap-1 rounded-2xl bg-surface p-1" [attr.aria-label]="'exercise.tabsLabel' | t">
            @for (tab of tabs; track tab.id) {
              <button type="button" role="tab" [id]="'tab-' + tab.id" [attr.aria-selected]="store.tab() === tab.id" [attr.aria-controls]="'panel-' + tab.id"
                      class="h-11 flex-1 rounded-xl text-sm font-bold transition-colors"
                      [class]="store.tab() === tab.id ? 'bg-accent text-on-accent' : 'text-muted'" (click)="store.setTab(tab.id)">
                {{ tab.key | t }}
              </button>
            }
          </div>

          <div role="tabpanel" [id]="'panel-' + store.tab()" [attr.aria-labelledby]="'tab-' + store.tab()" class="flex flex-col gap-4">
            @switch (store.tab()) {
              @case ('summary') {
                @if (store.sessions().length) {
                  <section class="flex flex-col gap-3 rounded-3xl bg-surface p-4">
                    <div class="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="radiogroup" [attr.aria-label]="'exercise.metricLabel' | t">
                      @for (m of store.metrics(); track m) {
                        <button type="button" role="radio" [attr.aria-checked]="store.activeMetric() === m" class="${CHIP}"
                                [class]="store.activeMetric() === m ? 'bg-accent text-on-accent' : 'bg-surface-2'" (click)="store.setMetric(m)">
                          {{ metricLabel(m) }}
                        </button>
                      }
                    </div>
                    <app-exercise-chart [points]="store.series()" [unit]="unit()" [label]="metricLabel(store.activeMetric())"
                                        [decimals]="store.activeMetric() === 'heaviest' || store.activeMetric() === 'e1rm'" />
                    <div class="flex gap-1 rounded-xl bg-surface-2 p-1" role="radiogroup" [attr.aria-label]="'exercise.periodLabel' | t">
                      @for (p of periods; track p) {
                        <button type="button" role="radio" [attr.aria-checked]="store.period() === p" class="h-11 flex-1 rounded-lg text-[13px] font-bold"
                                [class]="store.period() === p ? 'bg-surface shadow-sm' : 'text-muted'" (click)="store.setPeriod(p)">
                          {{ periodLabel(p) }}
                        </button>
                      }
                    </div>
                  </section>

                  @if (store.records(); as r) {
                    <section class="flex flex-col gap-2" aria-labelledby="ex-records">
                      <h2 id="ex-records" class="text-[15px] font-extrabold">🏆 {{ 'exercise.records' | t }}
                        <span class="text-xs font-semibold text-muted">· {{ 'records.sessions' | t: { n: r.sessions } }}</span>
                      </h2>
                      <div class="grid grid-cols-2 gap-2">
                        @if (r.bestE1rm; as e) {
                          <div class="flex flex-col gap-0.5 rounded-[14px] bg-surface px-3 py-2.5">
                            <span class="${LABEL}">e1RM</span>
                            <span class="font-display text-lg font-bold leading-tight">{{ kg(e.e1rm) }} <span class="text-xs text-muted">{{ 'common.kg' | t }}</span></span>
                            <span class="text-[11px] text-muted">{{ kg(e.kg) }} × {{ e.reps }} · {{ date(e.date) }}</span>
                          </div>
                        }
                        @if (r.heaviest; as h) {
                          <div class="flex flex-col gap-0.5 rounded-[14px] bg-surface px-3 py-2.5">
                            <span class="${LABEL}">{{ 'records.heaviest' | t }}</span>
                            <span class="font-display text-lg font-bold leading-tight">{{ kg(h.kg) }} <span class="text-xs text-muted">× {{ h.reps }}</span></span>
                            <span class="text-[11px] text-muted">{{ date(h.date) }}</span>
                          </div>
                        }
                        @if (r.bestVolume; as v) {
                          <div class="flex flex-col gap-0.5 rounded-[14px] bg-surface px-3 py-2.5">
                            <span class="${LABEL}">{{ 'records.volume' | t }}</span>
                            <span class="font-display text-lg font-bold leading-tight">{{ int(v.kg) }} <span class="text-xs text-muted">{{ 'common.kg' | t }}</span></span>
                            <span class="text-[11px] text-muted">{{ date(v.date) }}</span>
                          </div>
                        }
                        <div class="flex flex-col gap-0.5 rounded-[14px] bg-surface px-3 py-2.5">
                          <span class="${LABEL}">{{ 'records.mostReps' | t }}</span>
                          <span class="font-display text-lg font-bold leading-tight">{{ r.mostReps.reps }}</span>
                          <span class="text-[11px] text-muted">{{ date(r.mostReps.date) }}</span>
                        </div>
                      </div>
                    </section>
                  }
                } @else {
                  <p class="rounded-3xl border border-dashed border-stone-300 p-5 text-sm text-muted">{{ 'exercise.noHistory' | t }}</p>
                }
              }

              @case ('history') {
                <ul class="flex flex-col gap-2.5">
                  @for (s of store.sessions(); track s.workoutId) {
                    <li class="flex flex-col gap-1.5 rounded-3xl bg-surface p-4">
                      <div class="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                        <span class="text-[15px] font-extrabold">{{ date(s.date) }}</span>
                        <span class="min-w-0 flex-1 truncate text-xs text-muted">{{ s.dayTitle }}</span>
                        @if (s.isDeload) {
                          <span class="rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-bold text-muted">{{ 'today.deload' | t }}</span>
                        } @else if (store.recordDates().has(s.date)) {
                          <span class="rounded-full bg-warm-soft px-2 py-0.5 text-[11px] font-bold text-warm">🏆 {{ 'exercise.record' | t }}</span>
                        }
                      </div>
                      @for (l of s.logs; track l.id) {
                        <p class="font-display text-base font-bold tabular-nums">{{ sets(l) }}</p>
                      }
                    </li>
                  } @empty {
                    <li class="rounded-3xl border border-dashed border-stone-300 p-5 text-sm text-muted">{{ 'exercise.noHistory' | t }}</li>
                  }
                </ul>
              }

              @case ('howTo') {
                @if (store.technique(); as tech) {
                  <section class="flex flex-col gap-2 rounded-3xl bg-surface p-4" aria-labelledby="ex-steps">
                    <h2 id="ex-steps" class="text-[15px] font-extrabold">{{ 'exercise.steps' | t }}</h2>
                    <ol class="flex flex-col gap-2">
                      @for (step of tech.steps; track $index) {
                        <li class="flex gap-3 text-sm leading-snug">
                          <span class="flex size-6 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-bold text-on-accent" aria-hidden="true">{{ $index + 1 }}</span>
                          <span>{{ step }}</span>
                        </li>
                      }
                    </ol>
                  </section>
                  <section class="flex flex-col gap-2 rounded-3xl bg-surface p-4" aria-labelledby="ex-mistakes">
                    <h2 id="ex-mistakes" class="text-[15px] font-extrabold">{{ 'exercise.mistakes' | t }}</h2>
                    <ul class="flex flex-col gap-2">
                      @for (m of tech.mistakes; track $index) {
                        <li class="flex gap-2 text-sm leading-snug"><span class="text-red-600" aria-hidden="true">✕</span><span>{{ m }}</span></li>
                      }
                    </ul>
                  </section>
                } @else if (store.technique() === null) {
                  <p class="rounded-3xl bg-surface p-4 text-sm text-muted">{{ 'exercise.noTechnique' | t }}</p>
                } @else {
                  <div class="h-40 animate-pulse rounded-3xl bg-surface" role="status" [attr.aria-label]="'common.loading' | t"></div>
                }

                <a [href]="youtubeUrl()" target="_blank" rel="noopener" (click)="openYoutube($event)"
                   class="flex h-12 items-center justify-center gap-2 rounded-[14px] bg-[#FF0000] px-4 font-extrabold text-white">
                  <svg viewBox="0 0 24 24" class="size-5" fill="currentColor" aria-hidden="true"><path d="M23 7.2a3 3 0 0 0-2.1-2.1C19 4.6 12 4.6 12 4.6s-7 0-8.9.5A3 3 0 0 0 1 7.2 31 31 0 0 0 .5 12a31 31 0 0 0 .5 4.8 3 3 0 0 0 2.1 2.1c1.9.5 8.9.5 8.9.5s7 0 8.9-.5a3 3 0 0 0 2.1-2.1 31 31 0 0 0 .5-4.8 31 31 0 0 0-.5-4.8zM9.8 15.1V8.9L15.2 12z" /></svg>
                  {{ 'exercise.youtube' | t }}
                </a>
                @if (ex.mediaSlug) {
                  <p class="text-center text-[11px] text-muted">{{ 'exercise.credit' | t }}</p>
                }
              }
            }
          </div>
          }
        }
      }
    </div>
  `,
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
