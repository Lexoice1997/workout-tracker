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
  templateUrl: './targets-calculator.html',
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

