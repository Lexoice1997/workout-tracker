// apps/web/src/pages/history/ui/history.page.ts — тренировки по неделям, новые сверху
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SupabaseWorkoutRepository, WorkoutRepository, type HistoryEntry } from '@web/entities/workout';
import { t, TPipe, type TKey } from '@web/shared/i18n';
import { formatDateLabel, formatSets, formatWeekRange } from '@web/shared/lib/format';
import { UiButton } from '@web/shared/ui';
import { HistoryStore } from '../model/history.store';
import { HistoryCalendar } from './history-calendar';
import { ExerciseThumb } from '@web/entities/exercise';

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
  imports: [HistoryCalendar, RouterLink, UiButton, TPipe, ExerciseThumb],
  providers: [HistoryStore, { provide: WorkoutRepository, useClass: SupabaseWorkoutRepository }],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './history.page.html',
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
