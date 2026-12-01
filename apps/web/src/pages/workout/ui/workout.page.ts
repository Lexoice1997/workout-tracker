// apps/web/src/pages/workout/ui/workout.page.ts — тренировка: номера упражнений, таблица подходов, запись одним касанием
import {
  ChangeDetectionStrategy, Component, computed, DestroyRef, effect, ElementRef, inject, input, type OnInit, signal, untracked, viewChild,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { decide, e1rm, nextPlan, type SetLog, type Workout } from '@tracker/domain';
import { DayPlanStore, OfflineWorkoutRepository, WorkoutRepository, type ExerciseCardVm } from '@web/entities/workout';
import { FinishPanel } from '@web/features/finish-workout';
import { formatKg } from '@web/shared/lib/format';
import { hapticSelection, hapticSuccess, telegramWebApp } from '@web/shared/lib/telegram';
import { uuid } from '@web/shared/lib/uuid';
import { parseDecimal } from '@web/shared/ui';

const LABEL = 'text-xs font-extrabold uppercase tracking-[0.06em] text-muted';
const ARROW = 'flex size-11 shrink-0 items-center justify-center rounded-[14px] bg-surface text-ink disabled:opacity-35';
const STEP_BTN = 'h-[52px] rounded-[14px] bg-surface-2 text-[26px] font-semibold text-ink active:brightness-95 disabled:opacity-35';
const COLS = 'grid grid-cols-[40px_minmax(0,1fr)_minmax(0,1fr)_28px] items-center px-2';
const ROW = `${COLS} h-11 rounded-[14px] text-base`;
const NUM = 'flex size-7 items-center justify-center rounded-full text-[13px] font-extrabold';
const lowerFirst = (s: string) => s.charAt(0).toLocaleLowerCase('ru') + s.slice(1);
const range = (min: number, max: number) => (min === max ? `${min}` : `${min}–${max}`);

type Status = 'done' | 'part' | 'todo';

/** Итог упражнения: рекорд главного упражнения по расчётному максимуму — или просто «записано» */
interface Outcome {
  readonly e1rm: number;
  readonly delta: number;
}

interface Row {
  readonly num: number;
  readonly weight: string;
  readonly reps: string;
  readonly kind: 'done' | 'now' | 'plan';
}

@Component({
  selector: 'app-workout-page',
  imports: [FinishPanel, RouterLink],
  providers: [DayPlanStore, { provide: WorkoutRepository, useClass: OfflineWorkoutRepository }],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'closeSheet()' },
  template: `
    <main class="mx-auto flex min-h-dvh max-w-md flex-col gap-3.5 px-5 pt-4 pb-[max(20px,env(safe-area-inset-bottom))]">
      @switch (store.dayStatus()) {
        @case ('loading') {
          <div class="h-11 animate-pulse rounded-full bg-surface"></div>
          <div class="h-12 animate-pulse rounded-full bg-surface"></div>
          <div class="h-56 animate-pulse rounded-3xl bg-surface" aria-label="Загрузка"></div>
        }
        @case ('error') {
          <p class="text-sm text-red-600">{{ store.error() }}</p>
          <button type="button" class="h-11 self-start rounded-[14px] bg-surface px-4 font-bold" (click)="store.retry()">Повторить</button>
        }
        @case ('ready') {
          <header class="flex items-center gap-3">
            @if (!inTelegram) {
              <a routerLink="/today" aria-label="К экрану «Сегодня»" class="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface text-ink">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
              </a>
            }
            <div class="flex min-w-0 flex-1 flex-col">
              <span class="truncate font-display text-base font-bold">{{ dayTitle() }}</span>
              <span class="text-[13px] font-semibold text-muted">упражнение {{ index() + 1 }} из {{ store.cards().length }}</span>
            </div>
            <button #sheetOpener type="button" class="flex h-11 shrink-0 items-center gap-2 rounded-full bg-surface px-3.5 text-sm font-extrabold text-ink"
                    aria-haspopup="dialog" (click)="sheet.set(true)">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01" /></svg>
              Все
            </button>
          </header>

          <!-- номера упражнений: нажатие — переход -->
          <nav aria-label="Упражнения" class="grid justify-items-center gap-2" [style.grid-template-columns]="'repeat(' + store.cards().length + ', minmax(0, 1fr))'">
            @for (c of store.cards(); track c.slot.id; let i = $index) {
              <button type="button" [class]="circle(i, 'lg')" [attr.aria-label]="ariaFor(i)" [attr.aria-current]="i === index() ? 'step' : null" (click)="goTo(i)">
                @if (status(i) === 'done') {
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7" /></svg>
                } @else { {{ i + 1 }} }
              </button>
            }
          </nav>

          @if (finishing()) {
            <app-finish-panel [workout]="store.workout()!" [logged]="store.loggedCount()" [total]="store.cards().length"
                              (finished)="onFinished($event)" />
            <button type="button" class="h-11 self-center text-sm font-bold text-muted" (click)="finishing.set(false)">Вернуться к упражнениям</button>
          } @else if (card(); as c) {
            <section aria-label="Упражнение" class="flex items-center gap-2.5">
              <button type="button" class="${ARROW}" aria-label="Предыдущее упражнение" [disabled]="index() === 0" (click)="goTo(index() - 1)">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
              </button>
              <div class="flex min-w-0 flex-1 flex-col items-center gap-0.5 text-center">
                <h1 class="font-display text-xl font-bold leading-tight">{{ c.slot.name }}</h1>
                <span class="text-sm font-semibold text-muted">{{ planText() }}</span>
              </div>
              <button type="button" class="${ARROW}" aria-label="Следующее упражнение" [disabled]="index() === store.cards().length - 1" (click)="goTo(index() + 1)">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
              </button>
            </section>

            <!-- таблица подходов: записанные / текущий / план -->
            <section aria-label="Подходы" class="flex flex-col gap-0.5 rounded-3xl bg-surface px-3 py-2.5">
              <div class="${COLS} h-7 ${LABEL}" aria-hidden="true"><span>№</span><span>Вес</span><span>Повторы</span><span></span></div>
              @for (r of rows(); track r.num) {
                <div class="${ROW}" [class]="r.kind === 'now' ? 'bg-soft font-extrabold' : r.kind === 'done' ? 'font-bold' : 'font-semibold text-muted'">
                  <span class="${NUM}" [class]="r.kind === 'done' ? 'bg-accent text-on-accent' : r.kind === 'now' ? 'border-2 border-accent-text text-accent-text' : 'bg-surface-2 text-muted'">{{ r.num }}</span>
                  <span>{{ r.weight }}</span>
                  <span>{{ r.reps }}</span>
                  @if (r.kind === 'done') {
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"
                         role="img" aria-label="Записан" class="text-accent-text"><path d="M5 12.5l4.5 4.5L19 7" /></svg>
                  }
                </div>
              }
              <div class="flex items-center justify-between gap-2 px-2">
                <span class="min-w-0 truncate text-[13px] text-muted">{{ lastText() }}</span>
                <button type="button" class="h-10 shrink-0 text-sm font-extrabold text-accent-text" (click)="addSet()">+ подход</button>
              </div>
            </section>

            @if (!exerciseDone()) {
              <section aria-label="Ввод подхода" class="grid grid-cols-2 gap-3 rounded-3xl bg-surface p-3.5">
                <div class="flex flex-col items-center gap-1.5">
                  <label [for]="'w-' + c.slot.id" class="${LABEL}">Вес, кг</label>
                  @if (!bodyweight()) {
                    <input [id]="'w-' + c.slot.id" type="text" inputmode="decimal" [value]="weightText()" (change)="typeWeight($any($event.target).value)"
                           class="w-full min-w-0 bg-transparent text-center font-display text-[40px] font-bold leading-[1.1] text-accent-text outline-none" />
                    <div class="grid w-full grid-cols-2 gap-1.5">
                      <button type="button" class="${STEP_BTN}" [attr.aria-label]="'Минус ' + kg(step()) + ' кг'" [disabled]="weight() <= 0" (click)="addWeight(-step())">−</button>
                      <button type="button" class="${STEP_BTN}" [attr.aria-label]="'Плюс ' + kg(step()) + ' кг'" (click)="addWeight(step())">+</button>
                    </div>
                  } @else {
                    <span [id]="'w-' + c.slot.id" class="flex flex-1 items-center text-base font-bold text-muted">свой вес</span>
                  }
                </div>
                <div class="flex flex-col items-center gap-1.5">
                  <span class="${LABEL}">Повторы · {{ target() }}</span>
                  <output class="font-display text-[40px] font-bold leading-[1.1] tabular-nums" aria-live="polite">{{ reps() }}</output>
                  <div class="grid w-full grid-cols-2 gap-1.5">
                    <button type="button" class="${STEP_BTN}" aria-label="Минус повтор" [disabled]="reps() <= 1" (click)="addReps(-1)">−</button>
                    <button type="button" class="${STEP_BTN}" aria-label="Плюс повтор" [disabled]="reps() >= 50" (click)="addReps(1)">+</button>
                  </div>
                </div>
              </section>
            } @else {
              @if (outcome(); as o) {
                <section role="status" class="flex flex-col gap-1.5 rounded-3xl bg-good-bg p-[18px] text-good-text">
                  <span class="text-xs font-extrabold uppercase tracking-[0.06em] text-good-label">Новый рекорд</span>
                  <span class="font-display text-[22px] font-bold">{{ kg(round(o.e1rm)) }} кг расчётного максимума</span>
                  <span class="text-sm font-semibold">На {{ kg(roundHalf(o.delta)) }} кг больше прежнего лучшего. Можно вернуться и исправить любой подход.</span>
                </section>
              } @else {
                <section role="status" class="flex flex-col gap-1.5 rounded-3xl bg-surface p-[18px]">
                  <span class="${LABEL}">Упражнение записано</span>
                  <span class="font-display text-[22px] font-bold">{{ doneText() }}</span>
                  <span class="text-sm font-semibold text-muted">{{ advice() ?? 'Можно вернуться к любому упражнению через номера сверху.' }}</span>
                </section>
              }
            }

            <div class="mt-auto flex flex-col gap-2.5">
              @if (error(); as e) { <p role="alert" class="text-sm text-red-600">Не сохранилось: {{ e }}</p> }
              <button type="button" (click)="main()" [disabled]="saving()"
                      class="flex min-h-[68px] flex-col items-center justify-center gap-0.5 rounded-[20px] bg-accent px-4 text-on-accent disabled:opacity-60">
                <span class="text-[19px] font-extrabold">{{ mainLabel() }}</span>
                <span class="text-[13px] font-bold text-on-accent-muted">{{ mainSub() }}</span>
              </button>
            </div>
          } @else {
            <p class="text-sm text-muted">В этом дне нет упражнений.</p>
          }

          @if (sheet()) {
            <!-- шторка «Все упражнения»: закрывается по фону, крестику и Esc -->
            <div class="fixed inset-0 z-50 flex flex-col justify-end">
              <button type="button" class="absolute inset-0 bg-scrim" aria-label="Закрыть список" tabindex="-1" (click)="closeSheet()"></button>
              <section role="dialog" aria-modal="true" aria-labelledby="sheet-title"
                       class="relative mx-auto flex max-h-[85dvh] w-full max-w-md flex-col gap-3.5 overflow-y-auto rounded-t-[28px] bg-bg px-5 pt-2.5 pb-[max(24px,env(safe-area-inset-bottom))]">
                <span class="h-[5px] w-10 self-center rounded-full bg-track" aria-hidden="true"></span>
                <div class="flex items-center justify-between gap-3">
                  <div class="flex min-w-0 flex-col">
                    <h2 id="sheet-title" class="truncate font-display text-xl font-bold">{{ dayTitle() }}</h2>
                    <span class="text-sm font-semibold text-muted">{{ store.cards().length }} {{ exercisesWord(store.cards().length) }} · записано {{ completedCount() }}</span>
                  </div>
                  <button #sheetClose type="button" class="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface text-ink" aria-label="Закрыть" (click)="closeSheet()">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
                  </button>
                </div>
                <ul class="overflow-hidden rounded-[20px] bg-surface">
                  @for (c of store.cards(); track c.slot.id; let i = $index) {
                    <li class="border-b border-line last:border-b-0">
                      <button type="button" class="flex min-h-16 w-full items-center gap-3.5 px-4 py-2.5 text-left text-ink" [class.bg-soft]="i === index()"
                              [attr.aria-current]="i === index() ? 'step' : null" (click)="goTo(i); closeSheet()">
                        <span [class]="circle(i, 'sm')" aria-hidden="true">
                          @if (status(i) === 'done') {
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7" /></svg>
                          } @else { {{ i + 1 }} }
                        </span>
                        <span class="flex min-w-0 flex-1 flex-col gap-0.5">
                          <span class="text-[15px] font-extrabold">{{ c.slot.name }}</span>
                          <span class="text-[13px] font-semibold text-muted">{{ planOf(c, i) }}</span>
                        </span>
                        <span class="shrink-0 text-sm font-extrabold" [class]="status(i) === 'todo' ? 'text-muted' : 'text-accent-text'">{{ progressOf(c, i) }}</span>
                      </button>
                    </li>
                  }
                </ul>
                @if (!store.workout()?.finishedAt) {
                  <button type="button" class="h-14 rounded-[18px] bg-surface-2 text-base font-extrabold text-ink" (click)="openFinish()">Завершить тренировку</button>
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
  private readonly repo = inject(WorkoutRepository);
  private readonly router = inject(Router);

  /** ?day=<id>&date=YYYY-MM-DD — какой день программы (date — правка прошлой записи) */
  readonly day = input<string>();
  readonly date = input<string>();

  private readonly sheetOpener = viewChild<ElementRef<HTMLButtonElement>>('sheetOpener');
  private readonly sheetClose = viewChild<ElementRef<HTMLButtonElement>>('sheetClose');

  protected readonly inTelegram = telegramWebApp() !== null; // там системная «Назад»
  protected readonly kg = formatKg;
  protected readonly round = Math.round;
  protected readonly roundHalf = (n: number) => Math.max(0.5, Math.round(n * 2) / 2);

  protected readonly index = signal(0);
  protected readonly weight = signal(0);
  protected readonly reps = signal(0);
  /** Подходы текущего упражнения, записанные сегодня (лог перезаписывается после каждого подхода) */
  private readonly done = signal<readonly number[]>([]);
  /** «+ подход»: сколько подходов добавлено сверх плана, по слоту */
  private readonly extra = signal<Readonly<Record<string, number>>>({});
  private logId = uuid();
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly outcome = signal<Outcome | null>(null);
  protected readonly finishing = signal(false);
  protected readonly sheet = signal(false);

  protected readonly card = computed<ExerciseCardVm | null>(() => this.store.cards()[this.index()] ?? null);
  protected readonly bodyweight = computed(() => this.card()?.slot.stepKg === null);
  protected readonly step = computed(() => this.card()?.slot.stepKg ?? 2.5);
  protected readonly weightText = computed(() => formatKg(this.weight()));
  protected readonly dayTitle = computed(() => (this.store.day()?.title ?? '').replace(/\s*\((тяжёлый|объём)\)\s*$/i, ''));
  protected readonly target = computed(() => {
    const s = this.card()?.slot;
    return s ? range(s.repMin, s.repMax) : '';
  });

  /** Подходов по плану с учётом «+ подход» и уже записанных сверх плана */
  private plannedOf(c: ExerciseCardVm): number {
    return Math.max(c.plan.sets + (this.extra()[c.slot.id] ?? 0), c.logged?.reps.length ?? 0);
  }
  protected readonly planned = computed(() => {
    const c = this.card();
    return c ? Math.max(this.plannedOf(c), this.done().length) : 0;
  });
  protected readonly exerciseDone = computed(() => this.planned() > 0 && this.done().length >= this.planned());

  /** Статус упражнения для кружка: записано сегодня целиком / начато / не начато */
  protected status(i: number): Status {
    const c = this.store.cards()[i];
    if (!c) return 'todo';
    const n = i === this.index() ? this.done().length : (c.logged?.reps.length ?? 0);
    const need = i === this.index() ? this.planned() : this.plannedOf(c);
    return n >= need && n > 0 ? 'done' : n > 0 ? 'part' : 'todo';
  }

  protected readonly completedCount = computed(() => this.store.cards().filter((_, i) => this.status(i) === 'done').length);

  protected circle(i: number, size: 'lg' | 'sm'): string {
    const base = size === 'lg'
      ? 'flex aspect-square w-full max-w-[46px] items-center justify-center rounded-full font-display text-base font-bold'
      : 'flex size-9 shrink-0 items-center justify-center rounded-full font-display text-[13px] font-bold';
    const st = this.status(i);
    const color = st === 'done' ? 'bg-accent text-on-accent' : st === 'part' ? 'bg-soft text-accent-text' : 'bg-surface text-muted';
    const ring = size === 'lg' && i === this.index() ? ' shadow-[0_0_0_3px_var(--bg),0_0_0_5px_var(--accent-text)]' : '';
    return `${base} ${color}${ring}`;
  }

  protected ariaFor(i: number): string {
    const c = this.store.cards()[i];
    const st = this.status(i);
    return `${i + 1}. ${c?.slot.name ?? ''}${st === 'done' ? ', записано' : st === 'part' ? ', начато' : ''}`;
  }

  private weightLabel(c: ExerciseCardVm, w: number | null): string {
    return c.slot.stepKg === null ? 'свой вес' : w === null ? '— кг' : `${formatKg(w)} кг`;
  }

  /** «4 × 5–6 · 95 кг» */
  protected readonly planText = computed(() => {
    const c = this.card();
    return c ? `${this.planned()} × ${range(c.slot.repMin, c.slot.repMax)} · ${this.weightLabel(c, c.plan.weightKg)}` : '';
  });

  protected planOf(c: ExerciseCardVm, i: number): string {
    const sets = i === this.index() ? this.planned() : this.plannedOf(c);
    const w = c.slot.stepKg === null ? '' : c.plan.weightKg === null ? '' : ` · ${formatKg(c.plan.weightKg)} кг`;
    return `${sets} × ${range(c.slot.repMin, c.slot.repMax)}${w}`;
  }

  protected progressOf(c: ExerciseCardVm, i: number): string {
    if (this.status(i) === 'done') return 'готово';
    const n = i === this.index() ? this.done().length : (c.logged?.reps.length ?? 0);
    return `${n} / ${i === this.index() ? this.planned() : this.plannedOf(c)}`;
  }

  protected readonly rows = computed<readonly Row[]>(() => {
    const c = this.card();
    if (!c) return [];
    const done = this.done();
    const loggedWeight = c.logged?.weightKg ?? this.weight();
    return Array.from({ length: this.planned() }, (_, i): Row => {
      if (i < done.length) return { num: i + 1, weight: this.weightLabel(c, loggedWeight), reps: `× ${done[i]}`, kind: 'done' };
      if (i === done.length) return { num: i + 1, weight: this.weightLabel(c, this.weight()), reps: `× ${this.reps()}`, kind: 'now' };
      return { num: i + 1, weight: this.weightLabel(c, this.weight()), reps: `× ${range(c.slot.repMin, c.slot.repMax)}`, kind: 'plan' };
    });
  });

  /** «Прошлый раз: 92,5 × 6, 6, 6, 5» */
  protected readonly lastText = computed(() => {
    const l = this.card()?.last;
    if (!l) return 'Прошлый раз: — первая тренировка';
    return `Прошлый раз: ${this.bodyweight() ? '' : `${formatKg(l.weightKg)} × `}${l.reps.join(', ')}`;
  });

  protected readonly doneText = computed(() => {
    const reps = this.done().join(', ');
    return this.bodyweight() ? reps : `${formatKg(this.card()?.logged?.weightKg ?? this.weight())} кг × ${reps}`;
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
    for (let k = 1; k < cards.length; k++) {
      const j = (i + k) % cards.length;
      if (this.status(j) !== 'done') return j;
    }
    return null;
  });

  protected readonly mainLabel = computed(() => {
    if (this.saving()) return 'Сохраняю…';
    if (!this.exerciseDone()) return `Записать подход ${this.done().length + 1}`;
    const next = this.nextOpen();
    if (next !== null) return `Дальше: ${lowerFirst(this.store.cards()[next]!.slot.name)}`;
    return this.store.workout()?.finishedAt ? 'Готово' : 'Завершить тренировку';
  });
  protected readonly mainSub = computed(() => {
    if (!this.exerciseDone()) return this.bodyweight() ? `свой вес × ${this.reps()}` : `${formatKg(this.weight())} кг × ${this.reps()}`;
    const next = this.nextOpen();
    if (next !== null) return `упражнение ${next + 1} из ${this.store.cards().length}`;
    return this.store.workout()?.finishedAt ? 'к экрану «Сегодня»' : `все ${this.store.cards().length} ${this.exercisesWord(this.store.cards().length)} записаны`;
  });

  constructor() {
    const destroyRef = inject(DestroyRef);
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
        const first = cards.findIndex((c) => (c.logged?.reps.length ?? 0) < c.plan.sets);
        this.goTo(first === -1 ? 0 : first);
      });
    });

    // шторка открылась — фокус на «Закрыть»; закрылась — обратно на «Все»
    let wasOpen = false;
    effect(() => {
      const open = this.sheet();
      if (open) this.sheetClose()?.nativeElement.focus();
      else if (wasOpen) this.sheetOpener()?.nativeElement.focus();
      wasOpen = open;
    });
  }

  ngOnInit(): void {
    const date = this.date();
    this.store.load({ dayId: this.day(), date: date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : undefined });
  }

  /** Перейти к упражнению: подтянуть записанные сегодня подходы и начальные значения */
  protected goTo(i: number): void {
    const c = this.store.cards()[i];
    if (!c) return;
    this.index.set(i);
    this.finishing.set(false);
    this.error.set(null);
    this.outcome.set(null);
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

  protected closeSheet(): void {
    this.sheet.set(false);
  }

  protected openFinish(): void {
    this.sheet.set(false);
    this.finishing.set(true);
  }

  protected addSet(): void {
    const c = this.card();
    if (!c) return;
    if (this.planned() >= 10) return; // до 10 подходов: столько помещается в set_logs.reps
    const extra = this.planned() + 1 - c.plan.sets; // ровно на один подход больше, чем сейчас в таблице
    this.extra.update((e) => ({ ...e, [c.slot.id]: extra }));
    this.outcome.set(null);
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
    this.reps.update((r) => Math.min(50, Math.max(1, r + delta)));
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

  protected exercisesWord(n: number): string {
    const m10 = n % 10, m100 = n % 100;
    if (m10 === 1 && m100 !== 11) return 'упражнение';
    if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return 'упражнения';
    return 'упражнений';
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
      weightKg: this.bodyweight() ? 0 : this.weight(), // один вес на упражнение: так хранит set_logs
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
      if (reps.length >= this.planned() && c.slot.isMain) void this.evaluate(c, saved);
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : String(e));
    } finally {
      this.saving.set(false);
    }
  }

  /** Главное упражнение готово: рекорд, если расчётный максимум выше лучшего за всё время */
  private async evaluate(c: ExerciseCardVm, log: SetLog): Promise<void> {
    if (log.weightKg <= 0) return; // свой вес — без рекордов в килограммах
    const current = Math.max(...log.reps.map((r) => e1rm(log.weightKg, r)));
    try {
      const best = await this.repo.bestE1rm(c.slot.exerciseId, log.workoutId);
      if (this.card()?.slot.id !== c.slot.id) return; // пока считали, перешли к другому упражнению
      if (best !== null && current > best + 0.01) this.outcome.set({ e1rm: current, delta: current - best });
    } catch {
      /* без сети рекорд не покажем — не страшно */
    }
  }
}
