// apps/web/src/pages/workout/ui/workout.page.ts — тренировка одной страницей: все упражнения с таблицами подходов, таймер отдыха
import {
  ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, type OnInit, signal, untracked,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { setWeights, swapCandidates, workoutReview, type Exercise, type Workout, type WorkoutReview } from '@tracker/domain';
import { ProfileSettings, REST_CHOICES } from '@web/entities/profile';
import { ProgramRepository, SupabaseProgramRepository, type NewExercise } from '@web/entities/program';
import { DayPlanStore, OfflineWorkoutRepository, WorkoutRepository, type ExerciseCardVm } from '@web/entities/workout';
import { ExercisePicker } from '@web/features/add-exercise';
import { FinishPanel } from '@web/features/finish-workout';
import { LOCALE, t, TPipe, type TKey } from '@web/shared/i18n';
import { formatKg, formatRest } from '@web/shared/lib/format';
import { telegramWebApp } from '@web/shared/lib/telegram';
import { UiSheet } from '@web/shared/ui';
import { RestTimer } from '../model/rest-timer';
import { ExerciseLog, type ExerciseStats } from './exercise-log';
import { WorkoutReviewView } from './workout-review';

const SWAP_SCOPES: readonly { readonly id: SwapScope; readonly label: TKey }[] = [
  { id: 'today', label: 'swap.today' },
  { id: 'program', label: 'swap.program' },
];
const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
/** «Жим лёжа» → «жим лёжа»; аббревиатуру в начале («EZ-bar…») не трогаем */
const lowerFirst = (s: string) => (/^\p{Lu}{2}/u.test(s) ? s : s.charAt(0).toLocaleLowerCase(LOCALE) + s.slice(1));
/** Пометка в скобках в конце названия дня: «Низ A (тяжёлый)», «Lower A (heavy)» */
const DAY_TAG = /\s*\(([^)]+)\)\s*$/;
const LABEL = 'text-xs font-extrabold uppercase tracking-[0.06em] text-muted';
const RING = 2 * Math.PI * 90; // длина окружности кольца r=90
/** Отдых после подхода: варианты в шторке; 0 — выключен */
const QUICK_START = [60, 90, 120, 180] as const;

type Sheet = 'add' | 'swap' | 'finish' | 'rest' | 'review';
type SwapScope = 'today' | 'program';

@Component({
  selector: 'app-workout-page',
  imports: [ExerciseLog, ExercisePicker, FinishPanel, RouterLink, TPipe, UiSheet, WorkoutReviewView],
  providers: [
    DayPlanStore,
    RestTimer,
    { provide: WorkoutRepository, useClass: OfflineWorkoutRepository },
    { provide: ProgramRepository, useClass: SupabaseProgramRepository }, // своё упражнение — в каталог
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="mx-auto flex min-h-dvh max-w-md flex-col gap-3 px-4 pb-[max(24px,env(safe-area-inset-bottom))]">
      @switch (store.dayStatus()) {
        @case ('loading') {
          <div class="mt-4 h-12 animate-pulse rounded-full bg-surface"></div>
          <div class="h-64 animate-pulse rounded-3xl bg-surface" [attr.aria-label]="'common.loading' | t"></div>
          <div class="h-64 animate-pulse rounded-3xl bg-surface"></div>
        }
        @case ('error') {
          <p class="mt-4 text-sm text-red-600">{{ store.error() }}</p>
          <button type="button" class="h-11 self-start rounded-[14px] bg-surface px-4 font-bold" (click)="store.retry()">{{ 'common.retry' | t }}</button>
        }
        @case ('ready') {
          <!-- шапка прилипает: таймер и «Завершить» всегда под рукой -->
          <header class="sticky top-0 z-20 -mx-4 flex items-center gap-2 bg-bg/95 px-4 pt-3 pb-2.5 backdrop-blur">
            @if (!inTelegram) {
              <a routerLink="/today" [attr.aria-label]="'workout.back' | t" class="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface text-ink">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
              </a>
            }
            <h1 class="min-w-0 flex-1 truncate font-display text-base font-bold">{{ dayTitle() }}</h1>
            <button type="button" aria-haspopup="dialog" [attr.aria-label]="timerLabel()" (click)="openRest(null)"
                    class="relative flex h-11 shrink-0 items-center gap-1.5 overflow-hidden rounded-full px-3.5 text-sm font-extrabold"
                    [class]="timer.finished() ? 'bg-accent text-on-accent' : timer.running() ? 'bg-soft text-accent-text' : 'bg-surface text-ink'">
              @if (timer.running()) {
                <!-- полоса оставшегося времени: тает слева направо -->
                <span class="absolute inset-y-0 right-0 bg-accent/25" [style.width.%]="timer.left() * 100" aria-hidden="true"></span>
                <span class="relative font-display text-base tabular-nums">{{ rest(timer.remainingSec()) }}</span>
              } @else if (timer.finished()) {
                <span>{{ 'workout.timeUp' | t }}</span>
              } @else {
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="13" r="8" /><path d="M12 9v4l2.5 2.5M9 2h6" /></svg>
                {{ 'workout.rest' | t }}
              }
            </button>
            @if (store.workout()?.finishedAt) {
              <span class="shrink-0 rounded-full bg-good-bg px-3 py-1.5 text-xs font-extrabold text-good-label">{{ 'workout.finishedBadge' | t }}</span>
            } @else {
              <button type="button" class="h-11 shrink-0 rounded-full bg-accent px-4 text-sm font-extrabold text-on-accent" aria-haspopup="dialog" (click)="openFinish()">{{ 'workout.finish' | t }}</button>
            }
          </header>

          <!-- итоги по отмеченным подходам -->
          <div class="grid grid-cols-2 gap-2">
            <div class="flex flex-col gap-0.5 rounded-[18px] bg-surface px-4 py-3">
              <span class="${LABEL}">{{ 'workout.sets' | t }}</span>
              <span class="font-display text-lg font-bold">{{ totals().done }} <span class="text-sm font-semibold text-muted">{{ 'workout.of' | t: { total: totals().total } }}</span></span>
            </div>
            <div class="flex flex-col gap-0.5 rounded-[18px] bg-surface px-4 py-3">
              <span class="${LABEL}">{{ 'workout.volume' | t }}</span>
              <span class="font-display text-lg font-bold">{{ kg(round(totals().volume)) }} <span class="text-sm font-semibold text-muted">{{ 'common.kg' | t }}</span></span>
            </div>
          </div>

          @if (store.isDeload()) {
            <p class="rounded-[18px] bg-warm-soft px-4 py-3 text-sm font-semibold text-warm">
              {{ 'workout.deloadNote' | t }}
            </p>
          }

          <!-- track с exerciseId: заменили упражнение в программе — карточка собирается заново с новым планом -->
          @for (c of store.allCards(); track c.slot.id + c.slot.exerciseId) {
            <app-exercise-log [id]="'ex-' + c.slot.id" [card]="c" [workout]="store.workout()!" [restSec]="restOf(c)"
                              (swap)="openSwap(c.replaces?.id ?? c.slot.id)"
                              (saved)="store.onSaved($event)" (removed)="store.onRemoved($event)" (discard)="discard(c.slot.id)"
                              (setDone)="startRest(c)" (restClick)="openRest(c.slot.id)" (statsChange)="setStats(c.slot.id, $event)" />
          } @empty {
            <p class="text-sm text-muted">{{ 'workout.noExercises' | t }}</p>
          }

          <button type="button" class="flex h-14 items-center justify-center rounded-[18px] border-2 border-dashed border-track text-base font-extrabold text-accent-text"
                  aria-haspopup="dialog" (click)="openAdd()">{{ 'workout.addExerciseButton' | t }}</button>
          @if (!store.workout()?.finishedAt) {
            <button type="button" class="h-14 rounded-[18px] bg-accent text-base font-extrabold text-on-accent" aria-haspopup="dialog" (click)="openFinish()">{{ 'workout.finishWorkout' | t }}</button>
          } @else {
            <a routerLink="/today" class="flex h-14 items-center justify-center rounded-[18px] bg-surface text-base font-extrabold text-ink">{{ 'workout.back' | t }}</a>
          }

          @if (sheet(); as kind) {
            <!-- общая шторка: фон, крестик, Esc, фокус и блокировка прокрутки — внутри ui-sheet -->
            <ui-sheet [title]="sheetTitle(kind)" [subtitle]="sheetSubtitle(kind)" (closed)="closeSheet()">
                @switch (kind) {
                  @case ('add') {
                    <app-exercise-picker [catalog]="store.catalog()" [taken]="taken()" [pending]="adding()" [error]="addError()"
                                         (pick)="addExercise($event)" (create)="createExercise($event)" />
                  }
                  @case ('swap') {
                    <div class="mb-3 grid grid-cols-2 gap-1 rounded-[16px] bg-surface p-1" role="radiogroup" [attr.aria-label]="'swap.scope' | t">
                      @for (s of swapScopes; track s.id) {
                        <button type="button" role="radio" [attr.aria-checked]="swapScope() === s.id" (click)="swapScope.set(s.id)"
                                class="flex min-h-11 flex-col items-center justify-center rounded-[12px] px-2 py-1.5 text-sm font-extrabold"
                                [class]="swapScope() === s.id ? 'bg-accent text-on-accent' : 'text-ink'">
                          {{ s.label | t }}
                        </button>
                      }
                    </div>
                    <p class="mb-3 px-1 text-[13px] font-semibold text-muted">{{ (swapScope() === 'today' ? 'swap.todayHint' : 'swap.programHint') | t }}</p>
                    <app-exercise-picker [catalog]="store.catalog()" [taken]="taken()" [suggested]="swapSuggested()" [pending]="adding()" [error]="addError()"
                                         (pick)="swapTo($event)" (create)="swapToNew($event)" />
                  }
                  @case ('finish') {
                    <app-finish-panel [workout]="store.workout()!" [logged]="loggedTotal()" [total]="store.allCards().length" (finished)="onFinished($event)" />
                  }
                  @case ('review') {
                    @if (review(); as r) { <app-workout-review [review]="r" (done)="closeSheet()" /> }
                  }
                  @case ('rest') {
                    @if (timer.run(); as r) {
                      <div class="relative mx-auto size-[200px]">
                        <svg width="200" height="200" viewBox="0 0 200 200" class="-rotate-90" aria-hidden="true">
                          <circle cx="100" cy="100" r="90" fill="none" stroke="var(--track)" stroke-width="12" />
                          <circle cx="100" cy="100" r="90" fill="none" stroke="var(--accent-text)" stroke-width="12" stroke-linecap="round"
                                  [attr.stroke-dasharray]="ring" [attr.stroke-dashoffset]="ring * (1 - timer.left())" />
                        </svg>
                        <div class="absolute inset-0 flex flex-col items-center justify-center gap-1">
                          <span class="font-display text-5xl font-bold tabular-nums" role="timer" aria-live="off">{{ rest(timer.remainingSec()) }}</span>
                          <span class="text-sm font-semibold text-muted">{{ 'workout.of' | t: { total: rest(r.durationSec) } }}</span>
                        </div>
                      </div>
                      <div class="grid grid-cols-3 gap-2">
                        <button type="button" class="h-14 rounded-[18px] bg-surface text-base font-extrabold text-ink" (click)="timer.add(-15)">{{ 'workout.minus15' | t }}</button>
                        <button type="button" class="h-14 rounded-[18px] bg-accent text-base font-extrabold text-on-accent" (click)="skipRest()">{{ 'workout.skip' | t }}</button>
                        <button type="button" class="h-14 rounded-[18px] bg-surface text-base font-extrabold text-ink" (click)="timer.add(15)">{{ 'workout.plus15' | t }}</button>
                      </div>
                    } @else {
                      <div class="flex flex-col gap-2">
                        <span class="${LABEL}">{{ 'workout.startNow' | t }}</span>
                        <div class="grid grid-cols-4 gap-2">
                          @for (sec of quickStart; track sec) {
                            <button type="button" class="h-14 rounded-[18px] bg-surface font-display text-base font-bold text-ink" (click)="startQuick(sec)">{{ rest(sec) }}</button>
                          }
                        </div>
                      </div>
                    }
                    @if (restCard(); as c) {
                      <div class="flex flex-col gap-2 rounded-[20px] bg-surface p-4">
                        <span id="rest-for" class="text-sm font-extrabold">{{ 'workout.restAfterSet' | t: { name: lower(c.slot.name) } }}</span>
                        <div role="radiogroup" aria-labelledby="rest-for" class="flex flex-wrap gap-2">
                          @for (sec of restOptions; track sec) {
                            <button type="button" role="radio" [attr.aria-checked]="restOf(c) === sec" (click)="setRestFor(c, sec)"
                                    class="h-10 min-w-14 rounded-full px-3 text-sm font-extrabold"
                                    [class]="restOf(c) === sec ? 'bg-accent text-on-accent' : 'bg-surface-2 text-ink'">{{ sec === 0 ? ('common.off' | t) : rest(sec) }}</button>
                          }
                        </div>
                        <p class="text-[13px] font-semibold text-muted">
                          {{ (c.extra ? 'workout.restAutoToday' : 'workout.restAuto') | t }}
                        </p>
                        @if (restError(); as e) { <p role="alert" class="text-sm font-semibold text-red-600">{{ e }}</p> }
                      </div>
                    }
                  }
                }
            </ui-sheet>
          }
        }
      }
    </main>
  `,
})
export class WorkoutPage implements OnInit {
  protected readonly store = inject(DayPlanStore);
  protected readonly timer = inject(RestTimer);
  private readonly router = inject(Router);
  private readonly repo = inject(WorkoutRepository);
  private readonly programs = inject(ProgramRepository);
  private readonly profile = inject(ProfileSettings);

  /** ?day=<id>&date=YYYY-MM-DD — какой день программы (date — правка прошлой записи) */
  readonly day = input<string>();
  readonly date = input<string>();


  protected readonly inTelegram = telegramWebApp() !== null; // там системная «Назад»
  protected readonly kg = formatKg;
  protected readonly rest = formatRest;
  protected readonly lower = lowerFirst;
  protected readonly round = Math.round;
  protected readonly ring = RING;
  protected readonly restOptions = REST_CHOICES;
  protected readonly quickStart = QUICK_START;

  protected readonly sheet = signal<Sheet | null>(null);
  protected readonly swapScopes = SWAP_SCOPES;
  /** Слот программы, который меняем */
  private readonly swapSlotId = signal<string | null>(null);
  protected readonly swapScope = signal<SwapScope>('today');
  protected readonly swapSlot = computed(() => this.store.slots().find((s) => s.id === this.swapSlotId()) ?? null);
  /** Аналоги: группа мышц — из каталога (у слота её нет) */
  protected readonly swapSuggested = computed(() => {
    const slot = this.swapSlot();
    const catalog = this.store.catalog() ?? [];
    const current = catalog.find((e) => e.id === slot?.exerciseId);
    return current ? swapCandidates(current, catalog, this.taken()) : [];
  });
  /** Разбор после завершения: показываем в шторке, закрыли — на «Сегодня» */
  protected readonly review = signal<WorkoutReview | null>(null);
  protected readonly adding = signal(false);
  protected readonly addError = signal<string | null>(null);
  protected readonly restError = signal<string | null>(null);
  /** Упражнение, для которого открыта шторка отдыха */
  private readonly restSlotId = signal<string | null>(null);
  /** Подходы и поднятый вес по карточкам — вживую, от самих карточек */
  private readonly stats = signal<Readonly<Record<string, ExerciseStats>>>({});

  protected readonly dayTitle = computed(() => (this.store.day()?.title ?? '').replace(DAY_TAG, ''));
  /** Упражнения, которые уже в тренировке: в каталоге их не предлагаем */
  protected readonly taken = computed(() => new Set(this.store.allCards().map((c) => c.slot.exerciseId)));
  protected readonly loggedTotal = computed(() => this.store.allCards().filter((c) => c.logged).length);

  /** «Подходы 3 из 20», «Поднято всего 1 710 кг»; карточка ещё не отчиталась — по сохранённому */
  protected readonly totals = computed<ExerciseStats>(() => {
    const live = this.stats();
    return this.store.allCards().reduce<ExerciseStats>((sum, c) => {
      const s = live[c.slot.id] ?? savedStats(c);
      return { done: sum.done + s.done, total: sum.total + s.total, volume: sum.volume + s.volume };
    }, { done: 0, total: 0, volume: 0 });
  });

  protected readonly restCard = computed(() => {
    const cards = this.store.allCards();
    const id = this.restSlotId() ?? this.timer.run()?.slotId;
    return cards.find((c) => c.slot.id === id) ?? null;
  });

  protected readonly timerLabel = computed(() => {
    if (this.timer.running()) return t('workout.timerRunning', { time: formatRest(this.timer.remainingSec()) });
    return t(this.timer.finished() ? 'workout.timerDone' : 'workout.timerIdle');
  });

  constructor() {
    const destroyRef = inject(DestroyRef);
    // экран не гаснет, пока открыта тренировка (где поддерживается)
    let lock: { release(): Promise<void> } | null = null;
    const wakeLock = (navigator as Navigator & { wakeLock?: { request(type: 'screen'): Promise<{ release(): Promise<void> }> } }).wakeLock;
    wakeLock?.request('screen').then((l) => (lock = l), () => undefined);
    destroyRef.onDestroy(() => void lock?.release());

    // вибрация в конце отдыха — по настройке
    effect(() => (this.timer.vibrate = this.profile.settings().restVibrate));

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
  }

  ngOnInit(): void {
    const date = this.date();
    this.store.load({ dayId: this.day(), date: date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : undefined });
    void this.profile.load();
  }

  /** Отдых упражнения: своё значение или по умолчанию из настроек */
  protected restOf(c: ExerciseCardVm): number {
    return c.slot.restSec ?? this.profile.settings().restDefaultSec;
  }

  protected setStats(slotId: string, s: ExerciseStats): void {
    this.stats.update((all) => ({ ...all, [slotId]: s }));
  }

  protected discard(slotId: string): void {
    this.stats.update((all) => Object.fromEntries(Object.entries(all).filter(([id]) => id !== slotId)));
    this.store.removeExtra(slotId);
  }

  protected startRest(c: ExerciseCardVm): void {
    this.timer.start(this.restOf(c), c.slot.id, c.slot.name);
  }

  protected sheetTitle(kind: Sheet): string {
    if (kind === 'review') return t('review.title');
    if (kind === 'swap') return t('swap.title');
    return t(kind === 'add' ? 'workout.addExercise' : kind === 'finish' ? 'workout.finishWorkout' : 'workout.rest');
  }

  protected sheetSubtitle(kind: Sheet): string {
    if (kind === 'add') return t('workout.addSubtitle');
    if (kind === 'swap') return t('swap.subtitle', { name: lowerFirst(this.swapSlot()?.name ?? '') });
    if (kind === 'review') return this.dayTitle();
    if (kind === 'finish') {
      const sum = this.totals();
      return t('workout.finishSubtitle', { done: sum.done, total: sum.total, kg: formatKg(Math.round(sum.volume)) });
    }
    const run = this.timer.run();
    if (run) return t('workout.restSubtitle', { name: lowerFirst(run.name) });
    return t('workout.timerStopped');
  }

  private openSheet(kind: Sheet): void {
    this.sheet.set(kind);
  }

  protected closeSheet(): void {
    const wasReview = this.sheet() === 'review';
    this.sheet.set(null);
    if (wasReview) void this.router.navigateByUrl('/today', { replaceUrl: true });
  }

  protected openFinish(): void {
    this.openSheet('finish');
  }

  /** Шторка отдыха: для упражнения из чипа, иначе для того, после которого идёт отдых, иначе для первого недоделанного */
  protected openRest(slotId: string | null): void {
    const cards = this.store.allCards();
    const fallback = cards.find((c) => (this.stats()[c.slot.id]?.done ?? 0) < (this.stats()[c.slot.id]?.total ?? c.plan.sets)) ?? cards[0];
    this.restSlotId.set(slotId ?? this.timer.run()?.slotId ?? fallback?.slot.id ?? null);
    this.restError.set(null);
    this.timer.dismiss();
    this.openSheet('rest');
  }

  protected startQuick(sec: number): void {
    const c = this.restCard();
    this.timer.start(sec, c?.slot.id ?? '', c?.slot.name ?? t('workout.restFallback'));
  }

  protected skipRest(): void {
    this.timer.skip();
    this.closeSheet();
  }

  protected setRestFor(c: ExerciseCardVm, sec: number): void {
    this.restError.set(null);
    this.store.setRest(c.slot.id, sec).catch((e: unknown) => this.restError.set(t('common.notSaved', { error: message(e) })));
  }

  /** «+ упражнение»: каталог грузится при первом открытии */
  protected openAdd(): void {
    this.addError.set(null);
    this.openSheet('add');
    this.store.loadCatalog().catch((e: unknown) => this.addError.set(t('workout.catalogFailed', { error: message(e) })));
  }

  /** «Заменить» в карточке: по умолчанию — только на сегодня (тренажёр занят) */
  protected openSwap(slotId: string): void {
    this.swapSlotId.set(slotId);
    this.swapScope.set('today');
    this.addError.set(null);
    this.openSheet('swap');
    this.store.loadCatalog().catch((e: unknown) => this.addError.set(t('workout.catalogFailed', { error: message(e) })));
  }

  protected swapTo(ex: Exercise): void {
    void this.withSwap(async () => ex);
  }

  protected swapToNew(input: NewExercise): void {
    void this.withSwap(() => this.programs.createExercise(input));
  }

  private async withSwap(resolve: () => Promise<Exercise>): Promise<void> {
    const slotId = this.swapSlotId();
    if (this.adding() || !slotId) return;
    this.adding.set(true);
    this.addError.set(null);
    try {
      const ex = await resolve();
      const id = this.swapScope() === 'today' ? await this.store.swapToday(slotId, ex) : (await this.store.swapForever(slotId, ex), slotId);
      this.closeSheet();
      setTimeout(() => document.getElementById(`ex-${id}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' }));
    } catch (e) {
      this.addError.set(message(e));
    } finally {
      this.adding.set(false);
    }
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
      this.closeSheet();
      setTimeout(() => document.getElementById(`ex-${id}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' }));
    } catch (e) {
      this.addError.set(message(e));
    } finally {
      this.adding.set(false);
    }
  }

  protected async onFinished(workout: Workout): Promise<void> {
    this.store.onFinished(workout);
    this.timer.skip();
    this.review.set(await this.buildReview(workout.id));
    this.sheet.set('review'); // та же шторка: вместо «Завершить» — разбор
  }

  /** Советы на следующий раз: рекорды сверяем с лучшим e1RM до этой тренировки (без сети — без рекордов) */
  private async buildReview(workoutId: string): Promise<WorkoutReview> {
    const cards = this.store.allCards();
    const ids = [...new Set(cards.filter((c) => c.logged).map((c) => c.slot.exerciseId))];
    const best = await Promise.all(ids.map((id) => this.repo.bestE1rm(id, workoutId).catch(() => null)));
    return workoutReview({
      cards,
      bestBefore: Object.fromEntries(ids.map((id, i) => [id, best[i] ?? null])),
      isDeload: this.store.isDeload(),
    });
  }
}

/** Пока карточка не отчиталась: по сохранённому логу и плану */
function savedStats(c: ExerciseCardVm): ExerciseStats {
  const log = c.logged;
  if (!log) return { done: 0, total: c.plan.sets, volume: 0 };
  const weights = setWeights(log);
  const volume = log.reps.reduce((sum, r, i) => sum + r * (weights[i] ?? 0), 0);
  return { done: log.reps.length, total: Math.max(c.plan.sets, log.reps.length), volume };
}
