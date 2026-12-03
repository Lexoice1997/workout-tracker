// apps/web/src/pages/records/ui/records.page.ts — «Рекорды»: лучшее по каждому упражнению за всё время.
// Считает @tracker/domain (personalRecords) по истории тренировок; сверху — упражнения с весом по e1RM.
import { ChangeDetectionStrategy, Component, computed, inject, type OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { personalRecords, type ExerciseRecords } from '@tracker/domain';
import { SupabaseWorkoutRepository, WorkoutRepository } from '@web/entities/workout';
import { TPipe, t } from '@web/shared/i18n';
import { formatDateLabel, formatInt, formatKg } from '@web/shared/lib/format';
import { ExerciseThumb } from '@web/entities/exercise';

/** История для рекордов: «всё», но с потолком — дальше это годы тренировок */
const HISTORY_LIMIT = 2000;

@Component({
  selector: 'app-records-page',
  imports: [RouterLink, TPipe, ExerciseThumb],
  providers: [{ provide: WorkoutRepository, useClass: SupabaseWorkoutRepository }],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './records.page.html',
})
export class RecordsPage implements OnInit {
  private readonly repo = inject(WorkoutRepository);

  protected readonly status = signal<'loading' | 'ready' | 'error'>('loading');
  protected readonly error = signal<string | null>(null);
  protected readonly records = signal<readonly ExerciseRecords[]>([]);
  /** Первый в списке — с самым большим e1RM; у кого только свой вес — плашки нет */
  protected readonly top = computed(() => this.records().find((r) => r.bestE1rm) ?? null);

  protected readonly kg = (n: number) => formatKg(n);
  protected readonly int = (n: number) => formatInt(n);
  protected readonly date = (d: string) => formatDateLabel(d);

  ngOnInit(): void {
    void this.load();
  }

  protected async load(): Promise<void> {
    this.status.set('loading');
    this.error.set(null);
    try {
      const history = await this.repo.history(HISTORY_LIMIT);
      this.records.set(
        personalRecords(
          history.flatMap((h) =>
            h.workout.isDeload ? [] : h.logs.map(({ log, name }) => ({ ...log, date: h.workout.date, exercise: name })),
          ),
        ),
      );
      this.status.set('ready');
    } catch (e) {
      this.error.set(t('common.notSaved', { error: e instanceof Error ? e.message : String(e) }));
      this.status.set('error');
    }
  }
}
