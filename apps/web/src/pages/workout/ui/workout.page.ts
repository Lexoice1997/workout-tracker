// apps/web/src/pages/workout/ui/workout.page.ts — тренировка: подход за подходом, крупно, запись одним касанием
import {
  ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, type OnInit, signal, untracked,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { decide, e1rm, nextPlan, type SetLog, type Workout } from '@tracker/domain';
import { DayPlanStore, OfflineWorkoutRepository, WorkoutRepository, type ExerciseCardVm } from '@web/entities/workout';
import { FinishPanel } from '@web/features/finish-workout';
import { formatKg } from '@web/shared/lib/format';
import { hapticSelection, hapticSuccess, telegramWebApp } from '@web/shared/lib/telegram';
import { uuid } from '@web/shared/lib/uuid';
import { parseDecimal } from '@web/shared/ui';

const REST_SEC = 120;
const LABEL = 'text-xs font-extrabold uppercase tracking-[0.06em] text-muted';
const PLUS_MINUS = 'flex size-16 shrink-0 items-center justify-center rounded-full bg-surface-2 text-[30px] font-semibold text-ink active:brightness-95 disabled:opacity-30';
const lowerFirst = (s: string) => s.charAt(0).toLocaleLowerCase('ru') + s.slice(1);

/** Итог упражнения: рекорд по расчётному максимуму или подсказка на следующий раз */
type Outcome =
  | { readonly kind: 'record'; readonly e1rm: number; readonly delta: number }
  | { readonly kind: 'first'; readonly e1rm: number }
  | { readonly kind: 'done'; readonly advice: string };

const isComplete = (c: ExerciseCardVm) => (c.logged?.reps.length ?? 0) >= c.plan.sets;

@Component({
  selector: 'app-workout-page',
  imports: [FinishPanel, RouterLink],
  providers: [DayPlanStore, { provide: WorkoutRepository, useClass: OfflineWorkoutRepository }],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="mx-auto flex min-h-dvh max-w-md flex-col gap-[18px] px-5 pt-5 pb-[max(24px,env(safe-area-inset-bottom))]">
      @switch (store.dayStatus()) {
        @case ('loading') {
          <div class="h-11 animate-pulse rounded-full bg-surface"></div>
          <div class="h-40 animate-pulse rounded-3xl bg-surface" aria-label="Загрузка"></div>
        }
        @case ('error') {
          <p class="text-sm text-red-600">{{ store.error() }}</p>
          <button type="button" class="h-11 self-start rounded-[14px] bg-surface px-4 font-bold" (click)="store.retry()">Повторить</button>
        }
        @case ('ready') {
          <header class="flex flex-col gap-3">
            <div class="flex items-center justify-between gap-3">
              @if (!inTelegram) {
                <a routerLink="/today" aria-label="К экрану «Сегодня»" class="flex size-11 items-center justify-center rounded-full bg-surface text-ink">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
                </a>
              }
              <span class="min-w-0 flex-1 truncate font-display text-[15px] font-medium text-muted" [class.text-center]="!inTelegram">{{ store.day()?.title }}</span>
              <span class="w-11 text-right text-sm font-extrabold text-muted">{{ index() + 1 }} / {{ store.cards().length }}</span>
            </div>
            <!-- полоски упражнений: каждая — кнопка перехода (зона касания 44px, сама полоска 4px) -->
            <nav aria-label="Упражнения" class="grid gap-1" [style.grid-template-columns]="'repeat(' + store.cards().length + ', minmax(0, 1fr))'">
              @for (c of store.cards(); track c.slot.id; let i = $index) {
                <button type="button" class="flex h-6 items-center" [attr.aria-label]="(i + 1) + '. ' + c.slot.name + (complete(c) ? ', записано' : '')"
                        [attr.aria-current]="i === index() ? 'step' : null" (click)="goTo(i)">
                  <span class="h-1 w-full rounded-full" [class]="complete(c) || i === index() ? 'bg-accent' : 'bg-track'"
                        [class.opacity-50]="i === index() && !complete(c)"></span>
                </button>
              }
            </nav>
          </header>

          @if (finishing()) {
            <app-finish-panel [workout]="store.workout()!" [logged]="store.loggedCount()" [total]="store.cards().length"
                              (finished)="onFinished($event)" />
            <button type="button" class="h-11 self-center text-sm font-bold text-muted" (click)="finishing.set(false)">Вернуться к упражнениям</button>
          } @else if (card(); as c) {
            <section class="flex flex-col gap-2.5">
              <h1 class="font-display text-2xl font-bold leading-tight">{{ c.slot.name }}</h1>
              <div class="flex items-center gap-2.5">
                <span class="text-[15px] font-semibold text-muted">{{ setLabel() }}</span>
                <span class="flex gap-1.5" aria-hidden="true">
                  @for (p of pips(); track $index) {
                    <span class="block h-2 w-[18px] rounded-full"
                          [class]="p === 'done' ? 'bg-accent' : p === 'now' ? 'border-[1.5px] border-accent-text' : 'bg-track'"></span>
                  }
                </span>
              </div>
            </section>

            @if (!exerciseDone()) {
              @if (!bodyweight()) {
                <section aria-label="Вес" class="flex flex-col items-center gap-1 rounded-3xl bg-surface p-4">
                  <label [for]="'w-' + c.slot.id" class="${LABEL}">Вес, кг{{ c.last ? ' · прошлый раз ' + kg(c.last.weightKg) : c.plan.weightKg === null ? ' · подбери рабочий' : '' }}</label>
                  <div class="flex w-full items-center justify-between gap-2">
                    <button type="button" class="${PLUS_MINUS}" [attr.aria-label]="'Минус ' + kg(step()) + ' кг'" [disabled]="weight() <= 0" (click)="addWeight(-step())">−</button>
                    <input [id]="'w-' + c.slot.id" type="text" inputmode="decimal" [value]="weightText()" (change)="typeWeight($any($event.target).value)"
                           class="w-full min-w-0 bg-transparent text-center font-display text-[64px] font-bold leading-none text-accent-text outline-none" />
                    <button type="button" class="${PLUS_MINUS}" [attr.aria-label]="'Плюс ' + kg(step()) + ' кг'" (click)="addWeight(step())">+</button>
                  </div>
                </section>
              }
              <section aria-label="Повторы" class="flex flex-col items-center gap-1 rounded-3xl bg-surface p-4">
                <span class="${LABEL}">Повторы · цель {{ target() }}</span>
                <div class="flex w-full items-center justify-between gap-2">
                  <button type="button" class="${PLUS_MINUS}" aria-label="Минус повтор" [disabled]="reps() <= 0" (click)="addReps(-1)">−</button>
                  <output class="font-display text-[64px] font-bold leading-none tabular-nums" aria-live="polite">{{ reps() }}</output>
                  <button type="button" class="${PLUS_MINUS}" aria-label="Плюс повтор" [disabled]="reps() >= 50" (click)="addReps(1)">+</button>
                </div>
              </section>
            } @else {
              @switch (outcome()?.kind) {
                @case ('record') {
                  <section role="status" class="flex flex-col gap-2.5 rounded-3xl bg-good-bg p-5 text-good-text">
                    <span class="text-[13px] font-extrabold uppercase tracking-[0.06em] text-good-label">Новый рекорд</span>
                    <span class="font-display text-[44px] font-bold leading-none">{{ kg(recordValue()) }} кг</span>
                    <p class="text-base font-semibold leading-[1.45]">Расчётный максимум в упражнении «{{ lower(c.slot.name) }}» вырос на {{ kg(recordDelta()) }} кг. Так держать.</p>
                  </section>
                }
                @case ('first') {
                  <section role="status" class="flex flex-col gap-2.5 rounded-3xl bg-surface p-5">
                    <span class="${LABEL}">Первый результат</span>
                    <span class="font-display text-[44px] font-bold leading-none text-accent-text">{{ kg(recordValue()) }} кг</span>
                    <p class="text-base font-semibold leading-[1.45]">Расчётный максимум — от него и будем расти.</p>
                  </section>
                }
              }
              <section class="flex flex-col gap-1 rounded-3xl bg-surface p-5">
                <span class="${LABEL}">Записано</span>
                <span class="font-display text-xl font-bold">{{ doneText() }}</span>
                @if (advice(); as a) { <p class="text-[15px] text-muted">{{ a }}</p> }
                <button type="button" class="mt-1 h-11 self-start text-sm font-bold text-accent-text underline underline-offset-4" (click)="redo()">Переписать подходы</button>
              </section>
            }

            <div class="mt-auto flex flex-col gap-2.5">
              @if (error(); as e) { <p role="alert" class="text-sm text-red-600">Не сохранилось: {{ e }}</p> }
              @if (restLeft() > 0 && !exerciseDone()) {
                <div role="timer" class="flex h-[52px] items-center justify-between rounded-2xl border-[1.5px] border-accent-text pr-2 pl-4">
                  <span class="text-[15px] font-semibold">Отдых <b class="font-display text-accent-text tabular-nums">{{ restText() }}</b></span>
                  <button type="button" class="h-10 rounded-xl bg-surface-2 px-3 text-sm font-bold" (click)="skipRest()">Пропустить</button>
                </div>
              }
              <button type="button" (click)="main()" [disabled]="saving()"
                      class="flex min-h-[72px] flex-col items-center justify-center gap-0.5 rounded-[20px] bg-accent px-4 text-on-accent disabled:opacity-60">
                <span class="text-xl font-extrabold">{{ mainLabel() }}</span>
                <span class="text-[13px] font-bold text-on-accent-muted">{{ mainSub() }}</span>
              </button>
            </div>
          } @else {
            <p class="text-sm text-muted">В этом дне нет упражнений.</p>
          }
        }
      }
    </main>
  `,
})
export class WorkoutPage implements OnInit {
  protected readonly store = inject(DayPlanStore);
  private readonly repo = inject(WorkoutRepository);
  private readonly router = inject(Router);

  /** ?day=<id>&date=YYYY-MM-DD — какой день программы (date — правка прошлой записи) */
  readonly day = input<string>();
  readonly date = input<string>();

  protected readonly inTelegram = telegramWebApp() !== null; // там системная «Назад»
  protected readonly kg = formatKg;
  protected readonly lower = lowerFirst;
  protected readonly complete = isComplete;

  protected readonly index = signal(0);
  protected readonly weight = signal(0);
  protected readonly reps = signal(0);
  /** Подходы текущего упражнения, уже записанные (сохраняются в один лог после каждого подхода) */
  private readonly done = signal<readonly number[]>([]);
  private logId = uuid();
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly outcome = signal<Outcome | null>(null);
  protected readonly finishing = signal(false);

  private readonly restEnd = signal(0);
  private readonly now = signal(Date.now());

  protected readonly card = computed<ExerciseCardVm | null>(() => this.store.cards()[this.index()] ?? null);
  protected readonly bodyweight = computed(() => this.card()?.slot.stepKg === null);
  protected readonly step = computed(() => this.card()?.slot.stepKg ?? 2.5);
  protected readonly sets = computed(() => this.card()?.plan.sets ?? 0);
  protected readonly exerciseDone = computed(() => this.done().length >= this.sets() && this.sets() > 0);
  protected readonly weightText = computed(() => formatKg(this.weight()));
  protected readonly target = computed(() => {
    const s = this.card()?.slot;
    return s ? (s.repMin === s.repMax ? `${s.repMin}` : `${s.repMin}–${s.repMax}`) : '';
  });

  protected readonly pips = computed(() =>
    Array.from({ length: this.sets() }, (_, i) => (i < this.done().length ? 'done' : i === this.done().length ? 'now' : 'todo')),
  );
  protected readonly setLabel = computed(() =>
    this.exerciseDone() ? `Все ${this.sets()} подхода сделаны` : `Подход ${this.done().length + 1} из ${this.sets()}`,
  );
  protected readonly doneText = computed(() => {
    const reps = this.done().join(' · ');
    return this.bodyweight() ? `Повторы: ${reps}` : `${formatKg(this.weight())} кг × ${reps}`;
  });

  protected readonly recordValue = computed(() => {
    const o = this.outcome();
    return o && o.kind !== 'done' ? Math.round(o.e1rm) : 0;
  });
  protected readonly recordDelta = computed(() => {
    const o = this.outcome();
    return o?.kind === 'record' ? Math.max(0.5, Math.round(o.delta * 2) / 2) : 0;
  });

  /** Что делать в следующий раз — та же прогрессия, что считает план */
  protected readonly advice = computed(() => {
    const c = this.card();
    if (!c || !this.exerciseDone()) return null;
    if (this.store.workout()?.isDeload) return 'Разгрузка — прогрессию не двигаем.';
    const log = this.currentLog(this.done());
    switch (decide(c.slot, log)) {
      case 'add': {
        const next = nextPlan(c.slot, log, false).weightKg;
        return next === null ? null : `В следующий раз: ${formatKg(next)} кг.`;
      }
      case 'add-reps': return 'В следующий раз — добавь по повтору.';
      default: return `В следующий раз тот же вес — добей ${c.slot.repMax} во всех подходах.`;
    }
  });

  /** Следующее незаконченное упражнение после текущего (по кругу) */
  private readonly nextOpen = computed(() => {
    const cards = this.store.cards();
    const i = this.index();
    for (let k = 1; k <= cards.length; k++) {
      const j = (i + k) % cards.length;
      if (j !== i && !isComplete(cards[j]!)) return j;
    }
    return null;
  });

  protected readonly restLeft = computed(() => Math.max(0, Math.ceil((this.restEnd() - this.now()) / 1000)));
  protected readonly restText = computed(() => {
    const s = this.restLeft();
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  });

  protected readonly mainLabel = computed(() => {
    if (this.saving()) return 'Сохраняю…';
    if (!this.exerciseDone()) {
      return this.bodyweight() ? `Записать · ${this.reps()} повт.` : `Записать · ${formatKg(this.weight())} × ${this.reps()}`;
    }
    const next = this.nextOpen();
    if (next !== null) return `Дальше: ${lowerFirst(this.store.cards()[next]!.slot.name)}`;
    return this.store.workout()?.finishedAt ? 'Готово' : 'Завершить тренировку';
  });
  protected readonly mainSub = computed(() => {
    if (!this.exerciseDone()) return this.done().length ? 'одно касание — как в прошлом подходе' : 'одно касание — план на сегодня';
    const next = this.nextOpen();
    if (next !== null) return `упражнение ${next + 1} из ${this.store.cards().length}`;
    return this.store.workout()?.finishedAt ? 'к экрану «Сегодня»' : 'кардио и заметка — по желанию';
  });

  constructor() {
    const destroyRef = inject(DestroyRef);
    // таймер отдыха: тикаем, только пока он идёт
    const tick = setInterval(() => {
      if (this.restEnd() === 0) return;
      this.now.set(Date.now());
      if (this.restLeft() === 0) {
        this.restEnd.set(0);
        hapticSuccess(); // отдых кончился
      }
    }, 250);
    destroyRef.onDestroy(() => clearInterval(tick));

    // экран не гаснет, пока открыта тренировка (где поддерживается)
    let lock: { release(): Promise<void> } | null = null;
    const wakeLock = (navigator as Navigator & { wakeLock?: { request(type: 'screen'): Promise<{ release(): Promise<void> }> } }).wakeLock;
    wakeLock?.request('screen').then((l) => (lock = l), () => undefined);
    destroyRef.onDestroy(() => void lock?.release());

    // данные дня пришли — встаём на первое незаконченное упражнение
    let started = false;
    effect(() => {
      if (this.store.dayStatus() !== 'ready' || started) return;
      started = true;
      untracked(() => {
        const cards = this.store.cards();
        const first = cards.findIndex((c) => !isComplete(c));
        this.goTo(first === -1 ? 0 : first);
      });
    });
  }

  ngOnInit(): void {
    const date = this.date();
    this.store.load({ dayId: this.day(), date: date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : undefined });
  }

  /** Перейти к упражнению: подтянуть уже записанные подходы и начальные значения */
  protected goTo(i: number): void {
    const c = this.store.cards()[i];
    if (!c) return;
    this.index.set(i);
    this.finishing.set(false);
    this.error.set(null);
    this.outcome.set(null);
    this.restEnd.set(0);
    const logged = c.logged;
    this.logId = logged?.id ?? uuid();
    this.done.set(logged?.reps ?? []);
    this.weight.set(logged?.weightKg ?? c.plan.weightKg ?? c.last?.weightKg ?? 0);
    this.reps.set(this.initialReps(c, this.done()));
  }

  /** Повторы для следующего подхода: как в прошлом подходе → как в этот подход в прошлый раз → верх диапазона */
  private initialReps(c: ExerciseCardVm, done: readonly number[]): number {
    return done.at(-1) ?? c.last?.reps[done.length] ?? c.slot.repMax;
  }

  protected addWeight(delta: number): void {
    hapticSelection();
    this.weight.update((w) => Math.max(0, Number((w + delta).toFixed(2))));
  }

  protected typeWeight(raw: string): void {
    const n = parseDecimal(raw);
    this.weight.set(n === null || n < 0 ? this.weight() : Math.min(999, Number(n.toFixed(2))));
  }

  protected addReps(delta: number): void {
    hapticSelection();
    this.reps.update((r) => Math.min(50, Math.max(0, r + delta)));
  }

  protected skipRest(): void {
    this.restEnd.set(0);
  }

  protected redo(): void {
    this.done.set([]);
    this.outcome.set(null);
    const c = this.card();
    if (c) this.reps.set(this.initialReps(c, []));
  }

  protected main(): void {
    if (this.saving()) return;
    if (!this.exerciseDone()) {
      void this.record();
      return;
    }
    const next = this.nextOpen();
    if (next !== null) this.goTo(next);
    else if (this.store.workout()?.finishedAt) void this.router.navigateByUrl('/today');
    else this.finishing.set(true);
  }

  protected onFinished(workout: Workout): void {
    this.store.onFinished(workout);
    void this.router.navigateByUrl('/today', { replaceUrl: true });
  }

  private currentLog(reps: readonly number[]): SetLog {
    const c = this.card()!;
    return {
      id: this.logId,
      workoutId: this.store.workout()!.id,
      slotId: c.slot.id,
      exerciseId: c.slot.exerciseId,
      repMin: c.slot.repMin, // снимок диапазона на момент тренировки
      repMax: c.slot.repMax,
      weightKg: this.bodyweight() ? 0 : this.weight(),
      reps,
    };
  }

  /** Записать подход: лог упражнения перезаписывается целиком (тот же id), так каждый подход сразу в базе */
  private async record(): Promise<void> {
    const c = this.card(), workout = this.store.workout();
    if (!c || !workout) return;
    const reps = [...this.done(), this.reps()];
    this.saving.set(true);
    this.error.set(null);
    try {
      const saved = await this.repo.saveSetLog(workout, this.currentLog(reps));
      this.store.onSaved(saved);
      this.done.set(reps);
      hapticSuccess();
      if (reps.length < this.sets()) {
        this.restEnd.set(Date.now() + REST_SEC * 1000);
        this.now.set(Date.now());
      } else {
        this.restEnd.set(0);
        void this.evaluate(c, saved);
      }
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : String(e));
    } finally {
      this.saving.set(false);
    }
  }

  /** Последний подход сделан: рекорд по расчётному максимуму? Сравниваем с лучшим за всё время */
  private async evaluate(c: ExerciseCardVm, log: SetLog): Promise<void> {
    if (log.weightKg <= 0) return; // свой вес — без рекордов в килограммах
    const current = Math.max(...log.reps.map((r) => e1rm(log.weightKg, r)));
    try {
      const best = await this.repo.bestE1rm(c.slot.exerciseId, log.workoutId);
      if (this.card()?.slot.id !== c.slot.id) return; // пока считали, перешли к другому упражнению
      if (best === null) this.outcome.set({ kind: 'first', e1rm: current });
      else if (current > best + 0.01) this.outcome.set({ kind: 'record', e1rm: current, delta: current - best });
    } catch {
      /* без сети рекорд не покажем — не страшно */
    }
  }
}
