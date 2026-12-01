// apps/web/src/pages/workout/ui/workout.page.ts — тренировка одной страницей: все упражнения с таблицами подходов
import {
  ChangeDetectionStrategy, Component, computed, DestroyRef, effect, ElementRef, inject, input, type OnInit, signal, untracked, viewChild,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { setWeights, type Exercise, type Workout } from '@tracker/domain';
import { ProgramRepository, SupabaseProgramRepository, type NewExercise } from '@web/entities/program';
import { DayPlanStore, OfflineWorkoutRepository, WorkoutRepository } from '@web/entities/workout';
import { ExercisePicker } from '@web/features/add-exercise';
import { FinishPanel } from '@web/features/finish-workout';
import { formatKg } from '@web/shared/lib/format';
import { telegramWebApp } from '@web/shared/lib/telegram';
import { ExerciseLog } from './exercise-log';

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

@Component({
  selector: 'app-workout-page',
  imports: [ExerciseLog, ExercisePicker, FinishPanel, RouterLink],
  providers: [
    DayPlanStore,
    { provide: WorkoutRepository, useClass: OfflineWorkoutRepository },
    { provide: ProgramRepository, useClass: SupabaseProgramRepository }, // своё упражнение — в каталог
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'closeSheet()' },
  template: `
    <main class="mx-auto flex min-h-dvh max-w-md flex-col gap-3 px-4 pb-[max(24px,env(safe-area-inset-bottom))]">
      @switch (store.dayStatus()) {
        @case ('loading') {
          <div class="mt-4 h-12 animate-pulse rounded-full bg-surface"></div>
          <div class="h-64 animate-pulse rounded-3xl bg-surface" aria-label="Загрузка"></div>
          <div class="h-64 animate-pulse rounded-3xl bg-surface"></div>
        }
        @case ('error') {
          <p class="mt-4 text-sm text-red-600">{{ store.error() }}</p>
          <button type="button" class="h-11 self-start rounded-[14px] bg-surface px-4 font-bold" (click)="store.retry()">Повторить</button>
        }
        @case ('ready') {
          <!-- шапка прилипает: «Завершить» всегда под рукой -->
          <header class="sticky top-0 z-20 -mx-4 flex items-center gap-3 bg-bg/95 px-4 pt-3 pb-2.5 backdrop-blur">
            @if (!inTelegram) {
              <a routerLink="/today" aria-label="К экрану «Сегодня»" class="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface text-ink">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
              </a>
            }
            <div class="flex min-w-0 flex-1 flex-col">
              <h1 class="truncate font-display text-base font-bold">{{ dayTitle() }}</h1>
              <span class="text-[13px] font-semibold text-muted">{{ summary() }}</span>
            </div>
            @if (store.workout()?.finishedAt) {
              <span class="shrink-0 rounded-full bg-good-bg px-3 py-1.5 text-xs font-extrabold text-good-label">завершена</span>
            } @else {
              <button type="button" class="h-11 shrink-0 rounded-full bg-accent px-4 text-sm font-extrabold text-on-accent" aria-haspopup="dialog" (click)="openFinish()">Завершить</button>
            }
          </header>

          @if (store.isDeload()) {
            <p class="rounded-[18px] bg-warm-soft px-4 py-3 text-sm font-semibold text-warm">
              Неделя разгрузки: веса на 10% ниже, подходов как обычно. Прогрессию не двигаем.
            </p>
          }

          @for (c of store.allCards(); track c.slot.id) {
            <app-exercise-log [id]="'ex-' + c.slot.id" [card]="c" [workout]="store.workout()!"
                              (saved)="store.onSaved($event)" (removed)="store.onRemoved($event)" (discard)="store.removeExtra(c.slot.id)" />
          } @empty {
            <p class="text-sm text-muted">В этом дне нет упражнений — добавь своё.</p>
          }

          <button type="button" class="flex h-14 items-center justify-center rounded-[18px] border-2 border-dashed border-track text-base font-extrabold text-accent-text"
                  aria-haspopup="dialog" (click)="openAdd()">+ Добавить упражнение</button>
          @if (!store.workout()?.finishedAt) {
            <button type="button" class="h-14 rounded-[18px] bg-accent text-base font-extrabold text-on-accent" aria-haspopup="dialog" (click)="openFinish()">Завершить тренировку</button>
          } @else {
            <a routerLink="/today" class="flex h-14 items-center justify-center rounded-[18px] bg-surface text-base font-extrabold text-ink">К экрану «Сегодня»</a>
          }

          @if (sheet(); as kind) {
            <!-- шторка: закрывается по фону, крестику и Esc -->
            <div class="fixed inset-0 z-50 flex flex-col justify-end">
              <button type="button" class="absolute inset-0 bg-scrim" aria-label="Закрыть" tabindex="-1" (click)="closeSheet()"></button>
              <section role="dialog" aria-modal="true" aria-labelledby="sheet-title"
                       class="relative mx-auto flex max-h-[88dvh] w-full max-w-md flex-col gap-3.5 overflow-y-auto rounded-t-[28px] bg-bg px-5 pt-2.5 pb-[max(24px,env(safe-area-inset-bottom))]">
                <span class="h-[5px] w-10 self-center rounded-full bg-track" aria-hidden="true"></span>
                <div class="flex items-center justify-between gap-3">
                  <div class="flex min-w-0 flex-col">
                    <h2 id="sheet-title" class="truncate font-display text-xl font-bold">{{ kind === 'add' ? 'Добавить упражнение' : 'Завершить тренировку' }}</h2>
                    @if (kind === 'add') {
                      <span class="text-sm font-semibold text-muted">Только в эту тренировку — программа не изменится</span>
                    } @else {
                      <span class="text-sm font-semibold text-muted">{{ summary() }}</span>
                    }
                  </div>
                  <button #sheetClose type="button" class="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface text-ink" aria-label="Закрыть" (click)="closeSheet()">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
                  </button>
                </div>
                @if (kind === 'add') {
                  <app-exercise-picker [catalog]="store.catalog()" [taken]="taken()" [pending]="adding()" [error]="addError()"
                                       (pick)="addExercise($event)" (create)="createExercise($event)" />
                } @else {
                  <app-finish-panel [workout]="store.workout()!" [logged]="loggedTotal()" [total]="store.allCards().length" (finished)="onFinished($event)" />
                }
              </section>
            </div>
          }
        }
      }
    </main>
  `,
})
export class WorkoutPage implements OnInit {
  protected readonly store = inject(DayPlanStore);
  private readonly router = inject(Router);
  private readonly programs = inject(ProgramRepository);

  /** ?day=<id>&date=YYYY-MM-DD — какой день программы (date — правка прошлой записи) */
  readonly day = input<string>();
  readonly date = input<string>();

  private readonly sheetClose = viewChild<ElementRef<HTMLButtonElement>>('sheetClose');
  /** Кнопка, которая открыла шторку: после закрытия фокус возвращается на неё */
  private sheetOpener: HTMLElement | null = null;

  protected readonly inTelegram = telegramWebApp() !== null; // там системная «Назад»
  protected readonly sheet = signal<'add' | 'finish' | null>(null);
  protected readonly adding = signal(false);
  protected readonly addError = signal<string | null>(null);

  protected readonly dayTitle = computed(() => (this.store.day()?.title ?? '').replace(/\s*\((тяжёлый|объём)\)\s*$/i, ''));
  /** Упражнения, которые уже в тренировке: в каталоге их не предлагаем */
  protected readonly taken = computed(() => new Set(this.store.allCards().map((c) => c.slot.exerciseId)));
  protected readonly loggedTotal = computed(() => this.store.allCards().filter((c) => c.logged).length);

  /** «6 подходов · объём 4 250 кг» — по сохранённому */
  protected readonly summary = computed(() => {
    const cards = this.store.allCards();
    let sets = 0;
    let volume = 0;
    for (const c of cards) {
      const log = c.logged;
      if (!log) continue;
      const weights = setWeights(log);
      sets += log.reps.length;
      log.reps.forEach((r, i) => (volume += r * (weights[i] ?? 0)));
    }
    if (sets === 0) return `${cards.length} ${plural(cards.length, 'упражнение', 'упражнения', 'упражнений')} · ещё не начали`;
    return `${sets} ${plural(sets, 'подход', 'подхода', 'подходов')}${volume > 0 ? ` · объём ${formatKg(Math.round(volume))} кг` : ''}`;
  });

  constructor() {
    const destroyRef = inject(DestroyRef);
    // экран не гаснет, пока открыта тренировка (где поддерживается)
    let lock: { release(): Promise<void> } | null = null;
    const wakeLock = (navigator as Navigator & { wakeLock?: { request(type: 'screen'): Promise<{ release(): Promise<void> }> } }).wakeLock;
    wakeLock?.request('screen').then((l) => (lock = l), () => undefined);
    destroyRef.onDestroy(() => void lock?.release());

    // вернулся к начатой тренировке — прокрутить к первому недоделанному упражнению
    let started = false;
    effect(() => {
      if (this.store.dayStatus() !== 'ready' || started) return;
      started = true;
      untracked(() => {
        const cards = this.store.allCards();
        if (!cards.some((c) => c.logged)) return;
        const next = cards.find((c) => (c.logged?.reps.length ?? 0) < c.plan.sets);
        if (next) setTimeout(() => document.getElementById(`ex-${next.slot.id}`)?.scrollIntoView({ block: 'start' }));
      });
    });

    // шторка открылась — фокус на «Закрыть»; закрылась — обратно на кнопку, которая её открыла
    let wasOpen = false;
    effect(() => {
      const open = this.sheet() !== null;
      if (open) this.sheetClose()?.nativeElement.focus();
      else if (wasOpen) this.sheetOpener?.focus();
      wasOpen = open;
    });
  }

  ngOnInit(): void {
    const date = this.date();
    this.store.load({ dayId: this.day(), date: date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : undefined });
  }

  private openSheet(kind: 'add' | 'finish'): void {
    if (this.sheet() === null) this.sheetOpener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.sheet.set(kind);
  }

  protected closeSheet(): void {
    this.sheet.set(null);
  }

  protected openFinish(): void {
    this.openSheet('finish');
  }

  /** «+ упражнение»: каталог грузится при первом открытии */
  protected openAdd(): void {
    this.addError.set(null);
    this.openSheet('add');
    this.store.loadCatalog().catch((e: unknown) => this.addError.set(`Каталог не загрузился: ${message(e)}`));
  }

  protected addExercise(ex: Exercise): void {
    void this.withAdding(async () => ex);
  }

  /** Своё упражнение: сначала в каталог, потом в тренировку */
  protected createExercise(input: NewExercise): void {
    void this.withAdding(() => this.programs.createExercise(input));
  }

  private async withAdding(resolve: () => Promise<Exercise>): Promise<void> {
    if (this.adding()) return;
    this.adding.set(true);
    this.addError.set(null);
    try {
      const id = await this.store.addExtra(await resolve());
      this.sheetOpener = null; // фокус не возвращаем: прокрутим к новому упражнению
      this.closeSheet();
      setTimeout(() => document.getElementById(`ex-${id}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' }));
    } catch (e) {
      this.addError.set(message(e));
    } finally {
      this.adding.set(false);
    }
  }

  protected onFinished(workout: Workout): void {
    this.store.onFinished(workout);
    this.closeSheet();
    void this.router.navigateByUrl('/today', { replaceUrl: true });
  }
}

function plural(n: number, one: string, few: string, many: string): string {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}
