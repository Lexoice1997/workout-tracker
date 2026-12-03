// apps/web/src/pages/welcome/ui/welcome.page.ts — знакомство: цель, дни, опыт, о себе → программа и норма питания
import { ChangeDetectionStrategy, Component, computed, inject, type OnInit, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  ageFromBirthYear, calcTargets, isValidBody, waterTarget, type Activity, type Sex,
} from '@tracker/domain';
import { BodyMetricRepository, SupabaseBodyMetricRepository } from '@web/entities/body-metric';
import { BodyProfileRepository } from '@web/entities/profile';
import {
  ProgramRepository, SupabaseProgramRepository, type ProgramTemplate, type TrainingPreferences,
} from '@web/entities/program';
import { LOCALE, TPipe, type TKey } from '@web/shared/i18n';
import { formatInt, weekdayShort } from '@web/shared/lib/format';
import { parseDecimal } from '@web/shared/ui';
import { todayLocal } from '@web/shared/lib/local-date';

type Goal = TrainingPreferences['goal'];
type Experience = TrainingPreferences['experience'];

/** title/sub — ключи словаря, переводятся в шаблоне */
interface Option<T> {
  readonly id: T;
  readonly title: TKey;
  readonly sub: TKey;
}

const GOALS: readonly Option<Goal>[] = [
  { id: 'muscle', title: 'welcome.goals.muscle', sub: 'welcome.goals.muscleSub' },
  { id: 'strength', title: 'welcome.goals.strength', sub: 'welcome.goals.strengthSub' },
  { id: 'lean', title: 'welcome.goals.lean', sub: 'welcome.goals.leanSub' },
  { id: 'fit', title: 'welcome.goals.fit', sub: 'welcome.goals.fitSub' },
];

/** Подпись «раза в неделю» склоняется по самому числу — см. welcome.timesPerWeek */
const DAYS: readonly number[] = [2, 3, 4, 5];

const LEVELS: readonly Option<Experience>[] = [
  { id: 'new', title: 'welcome.levels.new', sub: 'welcome.levels.newSub' },
  { id: 'mid', title: 'welcome.levels.mid', sub: 'welcome.levels.midSub' },
  { id: 'pro', title: 'welcome.levels.pro', sub: 'welcome.levels.proSub' },
];

/** Дни в неделю → шаблон: 2–3 — всё тело, 4 — верх/низ, 5 — верх/низ + руки */
const TEMPLATE_BY_DAYS: Readonly<Record<number, string>> = {
  2: 'full-body-2', 3: 'full-body-3', 4: 'upper-lower-4', 5: 'upper-lower-arms-5',
};

/** Активность для нормы — из тренировок в неделю: отдельным вопросом не мучаем */
const ACTIVITY_BY_DAYS: Readonly<Record<number, Activity>> = { 2: 'light', 3: 'moderate', 4: 'moderate', 5: 'high' };
/** Последний шаг — готовая программа */
const LAST = 4;
const LITERS = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 2 });

@Component({
  selector: 'app-welcome-page',
  imports: [RouterLink, TPipe],
  providers: [
    { provide: ProgramRepository, useClass: SupabaseProgramRepository },
    { provide: BodyMetricRepository, useClass: SupabaseBodyMetricRepository },
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './welcome.page.html',
})
export class WelcomePage implements OnInit {
  private readonly repo = inject(ProgramRepository);
  private readonly router = inject(Router);
  private readonly body = inject(BodyProfileRepository);
  private readonly metrics = inject(BodyMetricRepository);

  protected readonly goals = GOALS;
  protected readonly days = DAYS;
  protected readonly levels = LEVELS;
  protected readonly weekday = weekdayShort;

  protected readonly step = signal(0);
  protected readonly goal = signal<Goal | null>(null);
  protected readonly daysPerWeek = signal<number | null>(null);
  protected readonly experience = signal<Experience | null>(null);

  // о себе: всё необязательно — без этого просто не будет нормы питания
  protected readonly sex = signal<Sex | null>(null);
  protected readonly birthYear = signal('');
  protected readonly height = signal('');
  protected readonly weight = signal('');
  protected readonly int = formatInt;
  protected readonly last = LAST;

  /** Анкета заполнена и правдоподобна — норма ккал, белка и воды; иначе null */
  protected readonly norm = computed(() => {
    const sex = this.sex();
    const birthYear = Number(this.birthYear());
    const heightCm = parseDecimal(this.height()) ?? Number.NaN;
    const weightKg = parseDecimal(this.weight()) ?? Number.NaN;
    const age = ageFromBirthYear(birthYear, new Date().getFullYear());
    if (!sex || !Number.isInteger(birthYear) || !isValidBody({ age, heightCm, weightKg })) return null;
    const activity = ACTIVITY_BY_DAYS[this.daysPerWeek() ?? 3] ?? 'moderate';
    const goal = this.goal() ?? 'fit';
    const t = calcTargets({ sex, age, heightCm, weightKg, activity, goal });
    return { ...t, waterMl: waterTarget(null, weightKg), sex, birthYear, heightCm, weightKg, activity, goal };
  });

  private readonly templates = signal<readonly ProgramTemplate[]>([]);
  protected readonly loadError = signal<string | null>(null);
  protected readonly pending = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly template = computed(() => {
    const key = TEMPLATE_BY_DAYS[this.daysPerWeek() ?? 3];
    return this.templates().find((t) => t.key === key) ?? null;
  });

  protected readonly canNext = computed(() => {
    switch (this.step()) {
      case 0: return this.goal() !== null;
      case 1: return this.daysPerWeek() !== null;
      case 2: return this.experience() !== null;
      case 3: return true; // «о себе» можно пропустить
      default: return this.template() !== null;
    }
  });

  async ngOnInit(): Promise<void> {
    try {
      this.templates.set(await this.repo.templates()); // грузим сразу: к экрану результата уже будут
    } catch (e) {
      this.loadError.set(e instanceof Error ? e.message : String(e));
    }
  }

  protected liters(ml: number): string {
    return LITERS.format(ml / 1000);
  }

  /** Анкета → профиль (пол, год, рост, активность, норма ккал и белка) и первый замер веса */
  private async saveBody(): Promise<void> {
    const n = this.norm();
    if (!n) return;
    await Promise.all([
      this.body.save(
        { sex: n.sex, birthYear: n.birthYear, heightCm: Math.round(n.heightCm), activity: n.activity, goal: n.goal },
        { kcal: n.kcal, protein: n.protein },
      ),
      this.metrics.save({ date: todayLocal(), weightKg: n.weightKg, waistCm: null, chestCm: null, bicepsRCm: null, bicepsLCm: null }),
    ]);
  }

  protected back(): void {
    this.error.set(null);
    this.step.update((s) => Math.max(0, s - 1));
  }

  protected async next(): Promise<void> {
    if (!this.canNext() || this.pending()) return;
    if (this.step() < LAST) {
      this.step.update((s) => s + 1);
      return;
    }
    const t = this.template();
    const goal = this.goal(), days = this.daysPerWeek(), experience = this.experience();
    if (!t || !goal || !days || !experience) return;
    this.pending.set(true);
    this.error.set(null);
    try {
      // ответы — в профиль; если не сохранились, программа важнее: не блокируем
      await this.repo.savePreferences({ goal, experience, daysPerWeek: days }).catch(() => undefined);
      await this.saveBody().catch(() => undefined); // норму можно задать и потом, в «Питании»
      await this.repo.createFromTemplate(t.id, todayLocal());
      await this.router.navigateByUrl('/today', { replaceUrl: true });
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : String(e));
    } finally {
      this.pending.set(false);
    }
  }
}
