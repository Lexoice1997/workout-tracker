// apps/web/src/pages/history/ui/history.page.ts — тренировки по неделям, новые сверху
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SupabaseWorkoutRepository, WorkoutRepository, type HistoryEntry } from '@web/entities/workout';
import { t, TPipe, type TKey } from '@web/shared/i18n';
import { formatDateLabel, formatSets, formatWeekRange } from '@web/shared/lib/format';
import { UiButton } from '@web/shared/ui';
import { HistoryStore } from '../model/history.store';
import { HistoryCalendar } from './history-calendar';

type View = 'list' | 'calendar';
const VIEW_KEY = 'history-view';
const VIEWS: readonly { readonly id: View; readonly label: TKey }[] = [
  { id: 'list', label: 'calendar.viewList' },
  { id: 'calendar', label: 'calendar.viewCalendar' },
];

/** Последняя вкладка — удобство, не данные: нет хранилища — просто список */
function savedView(): View {
  try {
    return localStorage.getItem(VIEW_KEY) === 'calendar' ? 'calendar' : 'list';
  } catch {
    return 'list';
  }
}

@Component({
  selector: 'app-history-page',
  imports: [HistoryCalendar, RouterLink, UiButton, TPipe],
  providers: [HistoryStore, { provide: WorkoutRepository, useClass: SupabaseWorkoutRepository }],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mx-auto flex max-w-2xl flex-col gap-4">
      <h1 class="text-2xl font-bold">{{ 'history.title' | t }}</h1>

      <div class="grid grid-cols-2 gap-1 rounded-[16px] bg-surface p-1" role="radiogroup" [attr.aria-label]="'calendar.view' | t">
        @for (v of views; track v.id) {
          <button type="button" role="radio" [attr.aria-checked]="view() === v.id" (click)="setView(v.id)"
                  class="h-11 rounded-[12px] text-sm font-extrabold" [class]="view() === v.id ? 'bg-accent text-on-accent' : 'text-ink'">{{ v.label | t }}</button>
        }
      </div>

      @if (view() === 'calendar') {
        <app-history-calendar />
      } @else {
      @switch (store.status()) {
        @case ('loading') {
          @for (i of [1, 2, 3]; track i) { <div class="h-20 animate-pulse rounded-2xl bg-stone-200"></div> }
        }
        @case ('error') {
          <p class="text-sm text-red-700">{{ store.error() }}</p>
          <button uiButton="secondary" size="md" type="button" class="self-start" (click)="store.load()">{{ 'common.retry' | t }}</button>
        }
        @case ('ready') {
          @if (store.error(); as e) { <p role="alert" class="text-sm text-red-700">{{ 'history.deleteFailed' | t: { error: e } }}</p> }

          @for (week of store.weeks(); track week.start) {
            <section class="flex flex-col gap-2" [attr.aria-label]="'history.week' | t: { range: range(week.start, week.end) }">
              <h2 class="px-1 pt-2 text-xs font-semibold tracking-wide text-stone-500 uppercase">{{ range(week.start, week.end) }}</h2>

              @for (entry of week.items; track entry.workout.id) {
                <article class="rounded-2xl border border-stone-200 bg-white">
                  <button type="button" class="flex w-full items-center justify-between gap-3 p-4 text-left"
                          [attr.aria-expanded]="store.expandedId() === entry.workout.id" (click)="store.toggle(entry.workout.id)">
                    <span class="flex min-w-0 flex-col gap-0.5">
                      <span class="text-base font-semibold">{{ dateLabel(entry.workout.date) }} · {{ entry.workout.dayTitle }}</span>
                      <span class="text-[13px] text-stone-600">{{ meta(entry) }}</span>
                    </span>
                    @if (entry.workout.isDeload) {
                      <span class="shrink-0 rounded-full bg-stone-100 px-2 py-0.5 text-xs font-semibold text-stone-700">{{ 'history.deload' | t }}</span>
                    } @else if (!entry.workout.finishedAt) {
                      <span class="shrink-0 rounded-full bg-accent-soft px-2 py-0.5 text-xs font-semibold text-accent">{{ 'history.inProgress' | t }}</span>
                    }
                  </button>

                  @if (store.expandedId() === entry.workout.id) {
                    <div class="flex flex-col gap-3 border-t border-stone-100 px-4 pt-3 pb-4">
                      <ul class="flex flex-col gap-2 text-sm">
                        @for (item of entry.logs; track item.log.id) {
                          <li class="flex justify-between gap-3">
                            <a [routerLink]="['/exercise', item.log.exerciseId]" class="-my-2 min-w-0 py-2 underline decoration-stone-300 underline-offset-4">{{ item.name }}</a>
                            <span class="shrink-0 font-medium tabular-nums">
                              {{ sets(item.log) }}
                            </span>
                          </li>
                        } @empty {
                          <li class="text-stone-600">{{ 'history.noSets' | t }}</li>
                        }
                      </ul>
                      @if (entry.workout.note) { <p class="text-sm text-stone-600">«{{ entry.workout.note }}»</p> }

                      @if (store.confirmDeleteId() === entry.workout.id) {
                        <div class="flex flex-col gap-2 rounded-xl bg-red-50 p-3">
                          <p class="text-sm text-red-900">{{ 'history.deleteConfirm' | t }}</p>
                          <div class="flex gap-2">
                            <button uiButton="danger" size="md" type="button" class="flex-1"
                                    [disabled]="store.deletingId() === entry.workout.id" (click)="store.remove(entry.workout.id)">
                              {{ (store.deletingId() === entry.workout.id ? 'history.deleting' : 'history.yesDelete') | t }}
                            </button>
                            <button uiButton="secondary" size="md" type="button" class="flex-1" (click)="store.cancelDelete()">{{ 'common.cancel' | t }}</button>
                          </div>
                        </div>
                      } @else {
                        <div class="flex gap-2">
                          @if (entry.workout.dayId) {
                            <a uiButton="secondary" size="md" class="flex-1" routerLink="/today"
                               [queryParams]="{ date: entry.workout.date, day: entry.workout.dayId }">{{ 'history.edit' | t }}</a>
                          }
                          <button uiButton="danger" size="md" type="button" class="flex-1" (click)="store.askDelete(entry.workout.id)">{{ 'common.delete' | t }}</button>
                        </div>
                      }
                    </div>
                  }
                </article>
              }
            </section>
          } @empty {
            <p class="text-sm text-stone-600">{{ 'history.empty' | t }}</p>
          }
        }
      }
      }
    </div>
  `,
})
export class HistoryPage {
  protected readonly store = inject(HistoryStore);
  protected readonly views = VIEWS;
  protected readonly view = signal<View>(savedView());

  protected setView(v: View): void {
    this.view.set(v);
    try {
      localStorage.setItem(VIEW_KEY, v);
    } catch {
      /* без хранилища вкладка просто не запомнится */
    }
  }
  protected readonly dateLabel = formatDateLabel;
  protected readonly range = formatWeekRange;
  protected readonly sets = formatSets;

  /** «4 упражнения · дорожка 15 мин» */
  protected meta(e: HistoryEntry): string {
    const cardio = e.workout.cardioMin ? t('history.cardio', { n: e.workout.cardioMin }) : '';
    return t('history.exercises', { n: e.logs.length }) + cardio;
  }
}
