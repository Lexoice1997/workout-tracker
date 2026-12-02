// apps/web/src/features/calc-targets/ui/targets-calculator.ts — калькулятор нормы калорий и белка.
// Пол, возраст, рост, вес, активность, цель → Миффлин — Сан Жеор (@tracker/domain) → «Применить» сохраняет норму в профиль.
import { ChangeDetectionStrategy, Component, computed, inject, type OnInit, output, signal } from '@angular/core';
import {
  ageFromBirthYear, calcTargets, isValidBody, type Activity, type FitnessGoal, type Sex,
} from '@tracker/domain';
import { BodyProfileRepository } from '@web/entities/profile';
import { TPipe, t, type TKey } from '@web/shared/i18n';
import { formatInt } from '@web/shared/lib/format';
import { UiButton, parseDecimal } from '@web/shared/ui';

const LABEL = 'text-[13px] font-semibold text-muted';
const INPUT = 'h-12 w-full rounded-xl border border-line bg-surface px-3 text-base tabular-nums outline-none focus:border-accent focus:ring-2 focus:ring-accent/30';
const CHIP = 'rounded-[14px] border border-line bg-surface px-3 py-2.5 text-left aria-checked:border-accent aria-checked:bg-soft';

interface Choice<T> {
  readonly id: T;
  readonly label: TKey;
  readonly hint?: TKey;
}

const SEXES: readonly Choice<Sex>[] = [
  { id: 'male', label: 'calc.male' },
  { id: 'female', label: 'calc.female' },
];
const ACTIVITIES: readonly Choice<Activity>[] = [
  { id: 'low', label: 'calc.activity.low', hint: 'calc.activity.lowHint' },
  { id: 'light', label: 'calc.activity.light', hint: 'calc.activity.lightHint' },
  { id: 'moderate', label: 'calc.activity.moderate', hint: 'calc.activity.moderateHint' },
  { id: 'high', label: 'calc.activity.high', hint: 'calc.activity.highHint' },
];
const GOALS: readonly Choice<FitnessGoal>[] = [
  { id: 'lean', label: 'calc.goal.lean' },
  { id: 'fit', label: 'calc.goal.fit' },
  { id: 'muscle', label: 'calc.goal.muscle' },
  { id: 'strength', label: 'calc.goal.strength' },
];

const num = (s: string): number => parseDecimal(s) ?? Number.NaN;

@Component({
  selector: 'app-targets-calculator',
  imports: [TPipe, UiButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (loading()) {
      <div class="h-64 animate-pulse rounded-[20px] bg-surface" [attr.aria-label]="'common.loading' | t"></div>
    } @else {
      <form class="flex flex-col gap-4" (submit)="$event.preventDefault(); apply()">
        <div class="grid grid-cols-2 gap-2" role="radiogroup" [attr.aria-label]="'calc.sex' | t">
          @for (c of sexes; track c.id) {
            <button type="button" role="radio" [attr.aria-checked]="sex() === c.id" (click)="sex.set(c.id)"
                    class="${CHIP} h-12 text-center text-[15px] font-bold">{{ c.label | t }}</button>
          }
        </div>

        <div class="grid grid-cols-3 gap-2">
          <label class="flex flex-col gap-1.5">
            <span class="${LABEL}">{{ 'calc.birthYear' | t }}</span>
            <input type="text" inputmode="numeric" maxlength="4" placeholder="1995" [value]="birthYear()" (input)="birthYear.set($any($event.target).value)" class="${INPUT}" />
          </label>
          <label class="flex flex-col gap-1.5">
            <span class="${LABEL}">{{ 'calc.height' | t }}</span>
            <input type="text" inputmode="numeric" maxlength="3" placeholder="178" [value]="height()" (input)="height.set($any($event.target).value)" class="${INPUT}" />
          </label>
          <label class="flex flex-col gap-1.5">
            <span class="${LABEL}">{{ 'calc.weight' | t }}</span>
            <input type="text" inputmode="decimal" maxlength="5" placeholder="78" [value]="weight()" (input)="weight.set($any($event.target).value)" class="${INPUT}" />
          </label>
        </div>

        <div class="flex flex-col gap-2">
          <span id="calc-activity" class="${LABEL}">{{ 'calc.activityLabel' | t }}</span>
          <div class="grid grid-cols-2 gap-2" role="radiogroup" aria-labelledby="calc-activity">
            @for (c of activities; track c.id) {
              <button type="button" role="radio" [attr.aria-checked]="activity() === c.id" (click)="activity.set(c.id)" class="${CHIP} flex flex-col gap-0.5">
                <span class="text-sm font-bold">{{ c.label | t }}</span>
                @if (c.hint) { <span class="text-[11px] font-semibold leading-tight text-muted">{{ c.hint | t }}</span> }
              </button>
            }
          </div>
        </div>

        <div class="flex flex-col gap-2">
          <span id="calc-goal" class="${LABEL}">{{ 'calc.goalLabel' | t }}</span>
          <div class="grid grid-cols-2 gap-2" role="radiogroup" aria-labelledby="calc-goal">
            @for (c of goals; track c.id) {
              <button type="button" role="radio" [attr.aria-checked]="goal() === c.id" (click)="goal.set(c.id)"
                      class="${CHIP} h-12 text-center text-sm font-bold">{{ c.label | t }}</button>
            }
          </div>
        </div>

        <!-- результат пересчитывается сразу, без кнопки «посчитать» -->
        @if (result(); as r) {
          <div class="flex flex-col gap-2 rounded-[20px] bg-accent p-4 text-on-accent" role="status">
            <div class="flex items-end justify-between gap-3">
              <div class="flex flex-col">
                <span class="text-xs font-extrabold uppercase tracking-[0.06em] text-on-accent-muted">{{ 'calc.kcal' | t }}</span>
                <span class="font-display text-3xl font-bold leading-none">{{ int(r.kcal) }}</span>
              </div>
              <div class="flex flex-col items-end">
                <span class="text-xs font-extrabold uppercase tracking-[0.06em] text-on-accent-muted">{{ 'calc.protein' | t }}</span>
                <span class="font-display text-3xl font-bold leading-none">{{ r.protein }} <span class="text-base">{{ 'report.g' | t }}</span></span>
              </div>
            </div>
            <span class="text-[13px] font-semibold text-on-accent-muted">{{ explain() }}</span>
          </div>
        } @else {
          <p class="rounded-[16px] bg-surface-2 px-3.5 py-3 text-[13px] text-muted">{{ 'calc.fillAll' | t }}</p>
        }

        @if (error(); as e) { <p role="alert" class="text-sm text-red-600">{{ e }}</p> }
        <button uiButton type="submit" [disabled]="!result() || saving()">{{ saving() ? ('calc.saving' | t) : ('calc.apply' | t) }}</button>
        <p class="text-xs text-muted">{{ 'calc.disclaimer' | t }}</p>
      </form>
    }
  `,
})
export class TargetsCalculator implements OnInit {
  private readonly repo = inject(BodyProfileRepository);

  /** Норма сохранена в профиль — экрану питания пора перечитать цели */
  readonly applied = output<{ kcal: number; protein: number }>();

  protected readonly sexes = SEXES;
  protected readonly activities = ACTIVITIES;
  protected readonly goals = GOALS;
  protected readonly int = (n: number) => formatInt(n);

  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly sex = signal<Sex | null>(null);
  protected readonly birthYear = signal('');
  protected readonly height = signal('');
  protected readonly weight = signal('');
  protected readonly activity = signal<Activity>('moderate');
  protected readonly goal = signal<FitnessGoal>('fit');

  private readonly thisYear = new Date().getFullYear();

  /** Всё заполнено и в разумных границах — считаем; иначе null */
  protected readonly body = computed(() => {
    const sex = this.sex();
    const birthYear = num(this.birthYear());
    const p = { age: ageFromBirthYear(birthYear, this.thisYear), heightCm: num(this.height()), weightKg: num(this.weight()) };
    return sex && Number.isInteger(birthYear) && isValidBody(p)
      ? { ...p, sex, birthYear, activity: this.activity(), goal: this.goal() }
      : null;
  });

  protected readonly result = computed(() => {
    const b = this.body();
    return b ? calcTargets(b) : null;
  });

  protected readonly explain = computed(() => {
    const r = this.result();
    if (!r) return '';
    const tdee = formatInt(r.tdee);
    if (Math.abs(r.kcalDelta) < 50) return t('calc.explainKeep', { tdee });
    return r.kcalDelta < 0
      ? t('calc.explainDeficit', { tdee, delta: formatInt(-r.kcalDelta) })
      : t('calc.explainSurplus', { tdee, delta: formatInt(r.kcalDelta) });
  });

  async ngOnInit(): Promise<void> {
    try {
      const d = await this.repo.load();
      this.sex.set(d.sex);
      this.birthYear.set(d.birthYear ? String(d.birthYear) : '');
      this.height.set(d.heightCm ? String(d.heightCm) : '');
      this.weight.set(d.weightKg ? String(d.weightKg).replace('.', ',') : '');
      if (d.activity) this.activity.set(d.activity);
      if (d.goal) this.goal.set(d.goal);
    } catch {
      /* без сети — пустая анкета, сохранение само покажет ошибку */
    } finally {
      this.loading.set(false);
    }
  }

  protected async apply(): Promise<void> {
    const b = this.body();
    const r = this.result();
    if (!b || !r || this.saving()) return;
    this.saving.set(true);
    this.error.set(null);
    try {
      await this.repo.save(
        { sex: b.sex, birthYear: b.birthYear, heightCm: Math.round(b.heightCm), activity: b.activity, goal: b.goal },
        { kcal: r.kcal, protein: r.protein },
      );
      this.applied.emit({ kcal: r.kcal, protein: r.protein });
    } catch (e) {
      this.error.set(t('common.notSaved', { error: e instanceof Error ? e.message : String(e) }));
    } finally {
      this.saving.set(false);
    }
  }
}

