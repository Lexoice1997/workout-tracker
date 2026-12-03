// apps/web/src/pages/workout/ui/exercise-log.ts — карточка упражнения: таблица подходов, у каждого свой вес и повторы
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, type OnInit, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BAR_KG, bestE1rm, decide, nextPlan, platesPerSide, setWeights, warmupSets, type SetLog, type Workout } from '@tracker/domain';
import { WorkoutRepository, type ExerciseCardVm } from '@web/entities/workout';
import { t, TPipe } from '@web/shared/i18n';
import { formatKg, formatRest } from '@web/shared/lib/format';
import { hapticSelection, hapticSuccess } from '@web/shared/lib/telegram';
import { uuid } from '@web/shared/lib/uuid';
import { parseDecimal } from '@web/shared/ui';

const COLS = 'grid grid-cols-[30px_minmax(0,1fr)_68px_56px_44px] items-center gap-1.5';
const INPUT = 'h-10 w-full min-w-0 rounded-[10px] text-center text-base font-extrabold text-ink outline-none placeholder:font-semibold placeholder:text-muted focus:ring-2 focus:ring-accent-text';
const CHIP = 'rounded-full px-2 py-0.5 text-xs font-extrabold';
const MAX_SETS = 10; // столько помещается в set_logs.reps

const range = (min: number, max: number) => (min === max ? `${min}` : `${min}–${max}`);
/** «25 + 5 + 1,25 / сторона», пустой гриф — «гриф»; не набирается — с остатком */
function platesLabel(totalKg: number): string {
  const load = platesPerSide(totalKg);
  if (!load) return '';
  if (load.perSide.length === 0) return t('warmup.bar');
  const side = load.perSide.map((p) => formatKg(p)).join(' + ');
  return load.restKg > 0 ? t('warmup.platesRest', { plates: side, rest: formatKg(load.restKg) }) : t('warmup.plates', { plates: side });
}

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
const parseReps = (s: string): number | null => (/^\d{1,3}$/.test(s.trim()) ? Math.min(100, Number(s.trim())) : null);
const parseWeight = (s: string): number | null => {
  const n = parseDecimal(s);
  return n === null || n < 0 ? null : Math.min(999, Number(n.toFixed(2)));
};

/** Строка таблицы: текст полей как ввёл человек (пусто — берём подсказку) и отметка «сделан» */
interface RowState {
  readonly weight: string;
  readonly reps: string;
  readonly done: boolean;
}

/** Для плашек в шапке: подходы и поднятый вес по отмеченным */
export interface ExerciseStats {
  readonly done: number;
  readonly total: number;
  readonly volume: number;
}

interface RowView extends RowState {
  readonly prev: string;
  readonly weightHint: number | null;
  readonly repsHint: number;
}

@Component({
  selector: 'app-exercise-log',
  imports: [RouterLink, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block scroll-mt-24' },
  template: `
    @let c = card();
    <section class="flex flex-col gap-2 rounded-3xl bg-surface p-3" [attr.aria-labelledby]="'ex-title-' + c.slot.id">
      <div class="flex items-start gap-2 px-1 pt-1">
        <div class="flex min-w-0 flex-1 flex-col gap-1">
          <h2 [id]="'ex-title-' + c.slot.id" class="font-display text-[17px] font-bold leading-tight">
            <!-- карточка упражнения: техника, история, рекорды; таймер отдыха переживёт переход (sessionStorage) -->
            <a [routerLink]="['/exercise', c.slot.exerciseId]" class="-my-2 inline-flex min-h-11 items-center gap-1 py-2">{{ c.slot.name }}<svg viewBox="0 0 24 24" class="size-4 shrink-0 text-muted" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg></a>
          </h2>
          <div class="flex flex-wrap items-center gap-1.5 text-[13px] font-semibold text-muted">
            <span>{{ planText() }}</span>
            @if (c.slot.isMain) { <span class="${CHIP} bg-soft text-accent-text">{{ 'log.main' | t }}</span> }
            @if (c.plan.isDeload && !bodyweight()) { <span class="${CHIP} bg-warm-soft text-warm">{{ 'log.deloadChip' | t }}</span> }
            @if (c.replaces; as r) {
              <span class="${CHIP} min-w-0 truncate bg-warm-soft text-warm">{{ 'swap.instead' | t: { name: r.name } }}</span>
            } @else if (c.extra) {
              <span class="${CHIP} bg-surface-2 text-muted">{{ 'log.extra' | t }}</span>
            }
          </div>
          <div class="flex flex-wrap gap-1.5">
            <button type="button" class="flex h-8 items-center gap-1.5 rounded-full bg-surface-2 px-2.5 text-xs font-extrabold"
                    [class]="restSec() > 0 ? 'text-ink' : 'text-muted'" aria-haspopup="dialog" (click)="restClick.emit()">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="13" r="8" /><path d="M12 9v4l2.5 2.5M9 2h6" /></svg>
              {{ restSec() > 0 ? ('log.rest' | t: { time: rest(restSec()) }) : ('log.restOff' | t) }}
            </button>
            @if (canSwap()) {
              <!-- тренажёр занят: аналог на ту же группу мышц -->
              <button type="button" class="flex h-8 items-center gap-1.5 rounded-full bg-surface-2 px-2.5 text-xs font-extrabold text-ink"
                      aria-haspopup="dialog" (click)="swap.emit()">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 4L3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7" /></svg>
                {{ 'swap.button' | t }}
              </button>
            }
          </div>
        </div>
        @if (complete()) {
          <span class="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent text-on-accent" role="img" [attr.aria-label]="'log.done' | t">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7" /></svg>
          </span>
        } @else {
          <span class="shrink-0 pt-0.5 text-sm font-extrabold" [class]="doneCount() > 0 ? 'text-accent-text' : 'text-muted'">{{ doneCount() }} / {{ rows().length }}</span>
        }
        @if (canDiscard()) {
          <button type="button" class="-mr-1 -mt-1 flex size-10 shrink-0 items-center justify-center rounded-full text-muted" [attr.aria-label]="'log.remove' | t" (click)="discard.emit()">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        }
      </div>

      @if (warmup(); as w) {
        <!-- разминка и блины: только для штанги, свёрнуто по умолчанию -->
        <details class="group mx-1 rounded-[14px] bg-surface-2 px-3 py-2">
          <summary class="flex min-h-9 cursor-pointer list-none items-center gap-2 text-[13px] font-extrabold text-ink [&::-webkit-details-marker]:hidden">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true" class="text-accent-text"><path d="M3 12h2M19 12h2M7 7v10M17 7v10M7 12h10" /></svg>
            <span class="shrink-0 whitespace-nowrap">{{ 'warmup.title' | t }}</span>
            <!-- свёрнуто — сразу видно, что вешать; раскрыто — то же в последней строке -->
            <span class="min-w-0 flex-1 truncate text-right font-semibold text-muted group-open:invisible">{{ w.platesText }}</span>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true" class="text-muted transition-transform group-open:rotate-180"><path d="M6 9l6 6 6-6" /></svg>
          </summary>
          <ul class="flex flex-col gap-1 pt-1.5 pb-1">
            @for (s of w.sets; track $index) {
              <li class="flex items-baseline justify-between gap-3 text-[13px]">
                <span class="font-bold tabular-nums">{{ kg(s.weightKg) }} × {{ s.reps }}</span>
                <span class="text-right text-muted">{{ s.plates }}</span>
              </li>
            }
            <li class="mt-1 flex items-baseline justify-between gap-3 border-t border-line pt-1.5 text-[13px]">
              <span class="font-extrabold tabular-nums text-accent-text">{{ kg(w.workKg) }} · {{ 'warmup.work' | t }}</span>
              <span class="text-right font-semibold">{{ w.platesText }}</span>
            </li>
          </ul>
        </details>
      }

      <div class="flex flex-col gap-1">
        <div class="${COLS} h-6 px-1 text-[11px] font-extrabold uppercase tracking-[0.06em] text-muted" aria-hidden="true">
          <span class="text-center">{{ 'log.colNo' | t }}</span><span class="text-center">{{ 'log.colPrev' | t }}</span><span class="text-center">{{ 'log.colKg' | t }}</span><span class="text-center">{{ 'log.colReps' | t }}</span><span></span>
        </div>
        @for (r of view(); track $index; let i = $index) {
          <div class="${COLS} rounded-[14px] px-1 py-1" [class]="r.done ? 'bg-soft' : ''">
            <span class="flex size-7 items-center justify-center justify-self-center rounded-full text-[13px] font-extrabold"
                  [class]="r.done ? 'bg-accent text-on-accent' : 'bg-surface-2 text-muted'">{{ i + 1 }}</span>
            <span class="truncate text-center text-[13px] font-semibold text-muted">{{ r.prev }}</span>
            @if (bodyweight()) {
              <span class="text-center text-[13px] font-bold text-muted">{{ 'log.bodyweightShort' | t }}</span>
            } @else {
              <input type="text" inputmode="decimal" autocomplete="off" class="${INPUT}" [class]="r.done ? 'bg-transparent' : 'bg-surface-2'"
                     [attr.aria-label]="'log.weightAria' | t: { n: i + 1 }" [value]="r.weight" [placeholder]="r.weightHint === null ? ('common.kg' | t) : kg(r.weightHint)"
                     (input)="setField(i, 'weight', $any($event.target).value)" (change)="commit(i)" />
            }
            <input type="text" inputmode="numeric" autocomplete="off" class="${INPUT}" [class]="r.done ? 'bg-transparent' : 'bg-surface-2'"
                   [attr.aria-label]="'log.repsAria' | t: { n: i + 1 }" [value]="r.reps" [placeholder]="'' + r.repsHint"
                   (input)="setField(i, 'reps', $any($event.target).value)" (change)="commit(i)" />
            <button type="button" class="flex size-11 items-center justify-center justify-self-center rounded-[12px] disabled:opacity-50"
                    [class]="r.done ? 'bg-accent text-on-accent' : 'bg-surface-2 text-muted'" [attr.aria-pressed]="r.done"
                    [attr.aria-label]="(r.done ? 'log.uncheckAria' : 'log.checkAria') | t: { n: i + 1 }" (click)="toggle(i)">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7" /></svg>
            </button>
          </div>
        }
      </div>

      <div class="flex gap-2">
        @if (canDropRow()) {
          <button type="button" class="h-10 flex-1 rounded-[12px] bg-surface-2 text-sm font-extrabold text-muted" (click)="dropRow()">{{ 'log.dropSet' | t }}</button>
        }
        <button type="button" class="h-10 flex-[2] rounded-[12px] bg-surface-2 text-sm font-extrabold text-ink disabled:opacity-40"
                [disabled]="rows().length >= maxSets" (click)="addRow()">{{ 'log.addSet' | t }}</button>
      </div>

      @if (error(); as e) { <p role="alert" class="px-1 text-sm font-semibold text-red-600">{{ e }}</p> }
      @if (record(); as rec) {
        <p role="status" class="rounded-[14px] bg-good-bg px-3 py-2 text-sm font-bold text-good-text">
          {{ 'log.record' | t: { e1rm: kg(round1(rec.e1rm)), delta: kg(roundHalf(rec.delta)) } }}
        </p>
      } @else if (advice(); as a) {
        <p class="px-1 text-[13px] font-semibold text-muted">{{ a }}</p>
      }
    </section>
  `,
})
export class ExerciseLog implements OnInit {
  private readonly repo = inject(WorkoutRepository);

  readonly card = input.required<ExerciseCardVm>();
  readonly workout = input.required<Workout>();
  /** Отдых после подхода у этого упражнения, секунды (уже с учётом настроек); 0 — выключен */
  readonly restSec = input(0);

  /** Лог сохранён (создан или перезаписан) */
  readonly saved = output<SetLog>();
  /** Сняли отметку с последнего подхода — лог удалён; ключ — как в DayPlanStore.todayLogs */
  readonly removed = output<string>();
  /** Убрать добавленное упражнение, по которому ничего не записано */
  readonly discard = output<void>();
  /** Подход отмечен — пора запускать отдых */
  readonly setDone = output<void>();
  /** Нажали чип «Отдых» — шторка таймера для этого упражнения */
  readonly restClick = output<void>();
  /** «Заменить»: у упражнения программы или у замены на сегодня, пока ничего не отмечено */
  readonly swap = output<void>();
  /** Подходы и поднятый вес — для шапки, вживую, ещё до сохранения */
  readonly statsChange = output<ExerciseStats>();

  protected readonly kg = formatKg;
  protected readonly rest = formatRest;
  protected readonly maxSets = MAX_SETS;
  protected readonly round1 = (n: number) => Math.round(n * 10) / 10;
  protected readonly roundHalf = (n: number) => Math.max(0.5, Math.round(n * 2) / 2);

  protected readonly rows = signal<readonly RowState[]>([]);
  protected readonly error = signal<string | null>(null);
  protected readonly record = signal<{ e1rm: number; delta: number } | null>(null);
  private logId = '';
  private stored = false; // лог уже есть в базе (или в очереди)
  private chain: Promise<void> = Promise.resolve();

  protected readonly bodyweight = computed(() => this.card().slot.stepKg === null);
  protected readonly doneCount = computed(() => this.rows().filter((r) => r.done).length);
  protected readonly complete = computed(() => this.rows().length > 0 && this.doneCount() === this.rows().length);
  protected readonly canDiscard = computed(() => this.card().extra && !this.stored && this.doneCount() === 0);
  protected readonly canSwap = computed(() => {
    const c = this.card();
    return (!c.extra || c.replaces !== null) && !c.logged && !this.stored && this.doneCount() === 0;
  });
  /** Убрать можно только лишний подход сверх плана, пока он не отмечен */
  protected readonly canDropRow = computed(() => {
    const rows = this.rows();
    return rows.length > this.card().plan.sets && rows.at(-1)?.done === false;
  });

  /** Разминка и блины к весу первого подхода — только для штанги и только если тяжелее пустого грифа */
  protected readonly warmup = computed(() => {
    if (this.card().slot.equipment !== 'barbell') return null;
    const first = this.view()[0];
    const workKg = first ? (parseWeight(first.weight) ?? first.weightHint) : null;
    if (workKg === null || workKg <= BAR_KG) return null;
    return {
      workKg,
      platesText: platesLabel(workKg),
      sets: warmupSets(workKg).map((s) => ({ ...s, plates: platesLabel(s.weightKg) })),
    };
  });

  /** «4 × 5–6 · 85 кг» */
  protected readonly planText = computed(() => {
    const { slot, plan } = this.card();
    const w = this.bodyweight()
      ? ` · ${t('log.bodyweight')}`
      : plan.weightKg === null ? '' : ` · ${formatKg(plan.weightKg)} ${t('common.kg')}`;
    return `${plan.sets} × ${range(slot.repMin, slot.repMax)}${w}`;
  });

  /**
   * Подсказки в пустых полях: вес — как в подходе выше, иначе план, иначе прошлый раз;
   * повторы — как в подходе выше, иначе этот подход в прошлый раз, иначе верх диапазона.
   */
  protected readonly view = computed<readonly RowView[]>(() => {
    const { slot, plan, last } = this.card();
    const lastWeights = last ? setWeights(last) : [];
    let weight: number | null = null;
    let reps: number | null = null;
    return this.rows().map((r, i) => {
      const weightHint = weight ?? plan.weightKg ?? lastWeights[i] ?? last?.weightKg ?? null;
      const repsHint = reps ?? last?.reps[i] ?? slot.repMax;
      weight = parseWeight(r.weight) ?? weightHint;
      reps = parseReps(r.reps) ?? repsHint;
      const lr = last?.reps[i];
      const prev = lr === undefined ? '—' : this.bodyweight() ? `× ${lr}` : `${formatKg(lastWeights[i] ?? 0)}×${lr}`;
      return { ...r, prev, weightHint, repsHint };
    });
  });

  /** Что делать в следующий раз — та же прогрессия, что считает план */
  protected readonly advice = computed(() => {
    if (!this.complete()) return null;
    if (this.workout().isDeload) return t('log.adviceDeload');
    const log = this.draftLog();
    if (!log) return null;
    const { slot } = this.card();
    switch (decide(slot, log)) {
      case 'add': {
        const next = nextPlan(slot, log, false).weightKg;
        return next === null ? null : t('log.adviceAdd', { kg: formatKg(next) });
      }
      case 'add-reps': return t('log.adviceAddReps');
      default: return t('log.adviceHold', { reps: slot.repMax });
    }
  });

  constructor() {
    effect(() => {
      const rows = this.rows();
      let volume = 0;
      let done = 0;
      for (const r of rows) {
        if (!r.done) continue;
        done++;
        volume += (this.bodyweight() ? 0 : (parseWeight(r.weight) ?? 0)) * (parseReps(r.reps) ?? 0);
      }
      this.statsChange.emit({ done, total: rows.length, volume });
    });
  }

  ngOnInit(): void {
    const c = this.card();
    const logged = c.logged;
    this.logId = logged?.id ?? (c.extra ? c.slot.id : uuid()); // у добавленного упражнения id лога = id карточки
    this.stored = logged !== null;
    const weights = logged ? setWeights(logged) : [];
    const done = (logged?.reps ?? []).map((r, i): RowState => ({
      weight: this.bodyweight() ? '' : formatKg(weights[i] ?? logged?.weightKg ?? 0),
      reps: String(r),
      done: true,
    }));
    const pending = Array.from({ length: Math.max(0, c.plan.sets - done.length) }, (): RowState => ({ weight: '', reps: '', done: false }));
    this.rows.set([...done, ...pending]);
  }

  protected setField(i: number, field: 'weight' | 'reps', value: string): void {
    this.rows.update((rows) => rows.map((r, k) => (k === i ? { ...r, [field]: value } : r)));
  }

  /** Поле отпустили: у отмеченного подхода правка сразу уходит в базу */
  protected commit(i: number): void {
    if (this.rows()[i]?.done) this.persist();
  }

  protected toggle(i: number): void {
    const v = this.view()[i];
    if (!v) return;
    if (v.done) {
      hapticSelection();
      this.patchRow(i, { done: false });
      this.record.set(null);
    } else {
      const weight = this.bodyweight() ? 0 : (parseWeight(v.weight) ?? v.weightHint);
      if (weight === null) {
        this.error.set(t('log.weightRequired', { n: i + 1 }));
        return;
      }
      hapticSuccess();
      // пустые поля фиксируем подсказкой: что видел человек, то и записали
      this.patchRow(i, { weight: this.bodyweight() ? '' : formatKg(weight), reps: String(parseReps(v.reps) ?? v.repsHint), done: true });
      this.setDone.emit();
    }
    this.persist();
  }

  protected addRow(): void {
    if (this.rows().length >= MAX_SETS) return;
    this.rows.update((rows) => [...rows, { weight: '', reps: '', done: false }]);
  }

  protected dropRow(): void {
    if (this.canDropRow()) this.rows.update((rows) => rows.slice(0, -1));
  }

  private patchRow(i: number, patch: Partial<RowState>): void {
    this.rows.update((rows) => rows.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  }

  /** Отмеченные подходы → лог упражнения; null — ни одного */
  private draftLog(): SetLog | null {
    const done = this.rows().filter((r) => r.done);
    if (done.length === 0) return null;
    const c = this.card();
    const weights = done.map((r) => (this.bodyweight() ? 0 : (parseWeight(r.weight) ?? 0)));
    return {
      id: this.logId,
      workoutId: this.workout().id,
      slotId: c.extra ? null : c.slot.id, // вне программы: лог без слота
      exerciseId: c.slot.exerciseId,
      repMin: c.slot.repMin, // снимок диапазона на момент тренировки
      repMax: c.slot.repMax,
      weightKg: Math.max(0, ...weights), // рабочий вес — по нему прогрессия
      reps: done.map((r) => parseReps(r.reps) ?? 0),
      weights,
    };
  }

  /** Сохранения идут по очереди: быстрые отметки подряд не обгоняют друг друга, в базу уходит последнее состояние */
  private persist(): void {
    this.chain = this.chain.then(() => this.flush());
  }

  private async flush(): Promise<void> {
    const workout = this.workout();
    const log = this.draftLog();
    this.error.set(null);
    try {
      if (!log) {
        if (!this.stored) return;
        await this.repo.deleteSetLog(this.logId, workout.id);
        this.stored = false;
        this.removed.emit(this.card().extra ? this.logId : this.card().slot.id);
        return;
      }
      const saved = await this.repo.saveSetLog(workout, log);
      this.stored = true;
      this.saved.emit(saved);
      if (this.complete() && this.card().slot.isMain) void this.evaluate(saved);
    } catch (e) {
      this.error.set(t('common.notSaved', { error: message(e) }));
    }
  }

  /** Главное упражнение готово: рекорд, если расчётный максимум выше лучшего за всё время */
  private async evaluate(log: SetLog): Promise<void> {
    if (log.weightKg <= 0) return; // свой вес — без рекордов в килограммах
    const current = bestE1rm(log);
    try {
      const best = await this.repo.bestE1rm(log.exerciseId, log.workoutId);
      if (best !== null && current > best + 0.01 && this.complete()) this.record.set({ e1rm: current, delta: current - best });
    } catch {
      /* без сети рекорд не покажем — не страшно */
    }
  }
}
