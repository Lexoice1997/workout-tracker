// apps/web/src/pages/records/ui/records.page.ts — «Рекорды»: лучшее по каждому упражнению за всё время.
// Считает @tracker/domain (personalRecords) по истории тренировок; сверху — упражнения с весом по e1RM.
import { ChangeDetectionStrategy, Component, computed, inject, type OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { personalRecords, type ExerciseRecords } from '@tracker/domain';
import { SupabaseWorkoutRepository, WorkoutRepository } from '@web/entities/workout';
import { TPipe, t } from '@web/shared/i18n';
import { formatDateLabel, formatInt, formatKg } from '@web/shared/lib/format';

const LABEL = 'text-[11px] font-extrabold uppercase tracking-[0.06em] text-muted';
/** История для рекордов: «всё», но с потолком — дальше это годы тренировок */
const HISTORY_LIMIT = 2000;

@Component({
  selector: 'app-records-page',
  imports: [RouterLink, TPipe],
  providers: [{ provide: WorkoutRepository, useClass: SupabaseWorkoutRepository }],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mx-auto flex max-w-xl flex-col gap-4">
      <header class="flex flex-col gap-1">
        <h1 class="font-display text-2xl font-bold">{{ 'records.title' | t }}</h1>
        <p class="text-sm text-muted">{{ 'records.subtitle' | t }}</p>
      </header>

      @switch (status()) {
        @case ('loading') {
          @for (i of [1, 2, 3]; track i) { <div class="h-28 animate-pulse rounded-3xl bg-surface"></div> }
        }
        @case ('error') {
          <p role="alert" class="text-sm text-red-600">{{ error() }}</p>
          <button type="button" class="h-11 self-start rounded-[14px] bg-surface px-4 font-bold" (click)="load()">{{ 'common.retry' | t }}</button>
        }
        @case ('ready') {
          @if (top(); as best) {
            <!-- самый сильный результат — крупно -->
            <section class="flex flex-col gap-1 rounded-3xl bg-accent p-5 text-on-accent" [attr.aria-label]="'records.topLabel' | t">
              <span class="text-xs font-extrabold uppercase tracking-[0.06em] text-on-accent-muted">🏆 {{ 'records.top' | t }}</span>
              <span class="font-display text-xl font-bold leading-tight">{{ best.exercise }}</span>
              <span class="font-display text-4xl font-bold leading-none">{{ kg(best.bestE1rm!.e1rm) }} <span class="text-lg">{{ 'common.kg' | t }}</span></span>
              <span class="text-sm font-semibold text-on-accent-muted">
                {{ 'records.e1rmFrom' | t: { kg: kg(best.bestE1rm!.kg), reps: best.bestE1rm!.reps, date: date(best.bestE1rm!.date) } }}
              </span>
            </section>
          }

          <ul class="flex flex-col gap-2.5">
            @for (r of records(); track r.exerciseId) {
              <li class="flex flex-col gap-3 rounded-3xl bg-surface p-4">
                <div class="flex items-baseline justify-between gap-3">
                  <h2 class="min-w-0 flex-1 text-[15px] font-extrabold">
                    <a [routerLink]="['/exercise', r.exerciseId]" class="-my-2 flex min-h-11 min-w-0 items-center gap-1 py-2"><span class="truncate">{{ r.exercise }}</span><svg viewBox="0 0 24 24" class="size-4 shrink-0 text-muted" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg></a>
                  </h2>
                  <span class="shrink-0 text-xs font-semibold text-muted">{{ 'records.sessions' | t: { n: r.sessions } }}</span>
                </div>
                @if (r.bestE1rm; as e) {
                  <div class="grid grid-cols-3 gap-2">
                    <div class="flex flex-col gap-0.5 rounded-[14px] bg-surface-2 px-3 py-2">
                      <span class="${LABEL}">e1RM</span>
                      <span class="font-display text-lg font-bold leading-tight">{{ kg(e.e1rm) }}</span>
                      <span class="text-[11px] text-muted">{{ date(e.date) }}</span>
                    </div>
                    <div class="flex flex-col gap-0.5 rounded-[14px] bg-surface-2 px-3 py-2">
                      <span class="${LABEL}">{{ 'records.heaviest' | t }}</span>
                      <span class="font-display text-lg font-bold leading-tight">{{ kg(r.heaviest!.kg) }}<span class="text-xs font-semibold text-muted"> × {{ r.heaviest!.reps }}</span></span>
                      <span class="text-[11px] text-muted">{{ date(r.heaviest!.date) }}</span>
                    </div>
                    <div class="flex flex-col gap-0.5 rounded-[14px] bg-surface-2 px-3 py-2">
                      <span class="${LABEL}">{{ 'records.volume' | t }}</span>
                      <span class="font-display text-lg font-bold leading-tight">{{ int(r.bestVolume!.kg) }}</span>
                      <span class="text-[11px] text-muted">{{ date(r.bestVolume!.date) }}</span>
                    </div>
                  </div>
                } @else {
                  <div class="flex items-baseline gap-2 rounded-[14px] bg-surface-2 px-3 py-2">
                    <span class="${LABEL}">{{ 'records.mostReps' | t }}</span>
                    <span class="font-display text-lg font-bold">{{ r.mostReps.reps }}</span>
                    <span class="text-[11px] text-muted">{{ date(r.mostReps.date) }}</span>
                  </div>
                }
              </li>
            } @empty {
              <li class="rounded-3xl border border-dashed border-stone-300 p-5 text-sm text-muted">{{ 'records.empty' | t }}</li>
            }
          </ul>
        }
      }
    </div>
  `,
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
