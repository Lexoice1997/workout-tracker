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

const OPTION =
  'flex flex-col gap-1 rounded-[18px] border-2 p-4 text-left text-ink transition-colors ' +
  'border-transparent bg-surface aria-checked:border-accent aria-checked:bg-soft';
const TITLE = 'font-display text-[26px] font-bold leading-tight';
const FIELD = 'h-14 w-full rounded-[16px] border-2 border-transparent bg-surface px-3.5 text-lg font-bold tabular-nums outline-none focus:border-accent';

@Component({
  selector: 'app-welcome-page',
  imports: [RouterLink, TPipe],
  providers: [
    { provide: ProgramRepository, useClass: SupabaseProgramRepository },
    { provide: BodyMetricRepository, useClass: SupabaseBodyMetricRepository },
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="mx-auto flex min-h-dvh max-w-md flex-col gap-6 px-5 pt-5 pb-[max(24px,env(safe-area-inset-bottom))]">
      <header class="flex items-center gap-3">
        @if (step() > 0) {
          <button type="button" [attr.aria-label]="'common.back' | t" (click)="back()"
                  class="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface text-ink">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
          </button>
        }
        <div class="grid flex-1 grid-cols-5 gap-1.5" aria-hidden="true">
          @for (i of [0, 1, 2, 3, 4]; track i) {
            <span class="h-1.5 rounded-full" [class]="i <= step() ? 'bg-accent' : 'bg-track'"></span>
          }
        </div>
        <span class="text-sm font-bold text-muted">{{ step() < last ? ('welcome.stepOf' | t: { step: step() + 1, total: last }) : ('welcome.done' | t) }}</span>
      </header>

      @switch (step()) {
        @case (0) {
          <section class="flex flex-col gap-5">
            <div class="flex flex-col gap-2">
              <h1 class="${TITLE}">{{ 'welcome.goalTitle' | t }}</h1>
              <p class="text-base text-muted">{{ 'welcome.goalHint' | t }}</p>
            </div>
            <div role="radiogroup" [attr.aria-label]="'welcome.goalLabel' | t" class="flex flex-col gap-2.5">
              @for (o of goals; track o.id) {
                <button type="button" role="radio" [attr.aria-checked]="goal() === o.id" (click)="goal.set(o.id)" class="${OPTION}">
                  <span class="text-[17px] font-extrabold">{{ o.title | t }}</span>
                  <span class="text-sm font-medium text-muted">{{ o.sub | t }}</span>
                </button>
              }
            </div>
          </section>
        }
        @case (1) {
          <section class="flex flex-col gap-5">
            <div class="flex flex-col gap-2">
              <h1 class="${TITLE}">{{ 'welcome.daysTitle' | t }}</h1>
              <p class="text-base text-muted">{{ 'welcome.daysHint' | t }}</p>
            </div>
            <div role="radiogroup" [attr.aria-label]="'welcome.daysLabel' | t" class="grid grid-cols-2 gap-2.5">
              @for (n of days; track n) {
                <button type="button" role="radio" [attr.aria-checked]="daysPerWeek() === n" (click)="daysPerWeek.set(n)"
                        class="${OPTION} gap-2 px-4 py-[18px]">
                  <span class="font-display text-[40px] font-bold leading-none">{{ n }}</span>
                  <span class="text-sm font-semibold text-muted">{{ 'welcome.timesPerWeek' | t: { n: n } }}</span>
                </button>
              }
            </div>
          </section>
        }
        @case (2) {
          <section class="flex flex-col gap-5">
            <div class="flex flex-col gap-2">
              <h1 class="${TITLE}">{{ 'welcome.levelTitle' | t }}</h1>
              <p class="text-base text-muted">{{ 'welcome.levelHint' | t }}</p>
            </div>
            <div role="radiogroup" [attr.aria-label]="'welcome.levelLabel' | t" class="flex flex-col gap-2.5">
              @for (o of levels; track o.id) {
                <button type="button" role="radio" [attr.aria-checked]="experience() === o.id" (click)="experience.set(o.id)" class="${OPTION}">
                  <span class="text-[17px] font-extrabold">{{ o.title | t }}</span>
                  <span class="text-sm font-medium text-muted">{{ o.sub | t }}</span>
                </button>
              }
            </div>
          </section>
        }
        @case (3) {
          <section class="flex flex-col gap-5">
            <div class="flex flex-col gap-2">
              <h1 class="${TITLE}">{{ 'welcome.bodyTitle' | t }}</h1>
              <p class="text-base text-muted">{{ 'welcome.bodyHint' | t }}</p>
            </div>
            <div class="grid grid-cols-2 gap-2.5" role="radiogroup" [attr.aria-label]="'calc.sex' | t">
              <button type="button" role="radio" [attr.aria-checked]="sex() === 'male'" (click)="sex.set('male')" class="${OPTION} items-center py-3.5 text-[17px] font-extrabold">{{ 'calc.male' | t }}</button>
              <button type="button" role="radio" [attr.aria-checked]="sex() === 'female'" (click)="sex.set('female')" class="${OPTION} items-center py-3.5 text-[17px] font-extrabold">{{ 'calc.female' | t }}</button>
            </div>
            <div class="grid grid-cols-3 gap-2.5">
              <label class="flex flex-col gap-1.5">
                <span class="text-[13px] font-semibold text-muted">{{ 'calc.birthYear' | t }}</span>
                <input type="text" inputmode="numeric" maxlength="4" placeholder="1995" [value]="birthYear()" (input)="birthYear.set($any($event.target).value)" class="${FIELD}" />
              </label>
              <label class="flex flex-col gap-1.5">
                <span class="text-[13px] font-semibold text-muted">{{ 'calc.height' | t }}</span>
                <input type="text" inputmode="numeric" maxlength="3" placeholder="178" [value]="height()" (input)="height.set($any($event.target).value)" class="${FIELD}" />
              </label>
              <label class="flex flex-col gap-1.5">
                <span class="text-[13px] font-semibold text-muted">{{ 'calc.weight' | t }}</span>
                <input type="text" inputmode="decimal" maxlength="5" placeholder="78" [value]="weight()" (input)="weight.set($any($event.target).value)" class="${FIELD}" />
              </label>
            </div>
            @if (norm(); as n) {
              <!-- норма считается сразу — видно, ради чего эти вопросы -->
              <div class="flex flex-col gap-3 rounded-[20px] bg-accent p-4 text-on-accent" role="status">
                <span class="text-xs font-extrabold uppercase tracking-[0.06em] text-on-accent-muted">{{ 'welcome.normTitle' | t }}</span>
                <div class="grid grid-cols-3 gap-2">
                  <div class="flex flex-col">
                    <span class="font-display text-2xl font-bold leading-none">{{ int(n.kcal) }}</span>
                    <span class="text-xs font-semibold text-on-accent-muted">{{ 'welcome.normKcal' | t }}</span>
                  </div>
                  <div class="flex flex-col">
                    <span class="font-display text-2xl font-bold leading-none">{{ n.protein }}</span>
                    <span class="text-xs font-semibold text-on-accent-muted">{{ 'welcome.normProtein' | t }}</span>
                  </div>
                  <div class="flex flex-col">
                    <span class="font-display text-2xl font-bold leading-none">{{ liters(n.waterMl) }}</span>
                    <span class="text-xs font-semibold text-on-accent-muted">{{ 'welcome.normWater' | t }}</span>
                  </div>
                </div>
              </div>
            } @else {
              <p class="rounded-[18px] bg-surface px-4 py-3 text-sm text-muted">{{ 'welcome.bodySkip' | t }}</p>
            }
          </section>
        }
        @default {
          <section class="flex flex-col gap-4">
            @if (template(); as tpl) {
              <div class="flex flex-col gap-2">
                <span class="text-[13px] font-extrabold uppercase tracking-[0.06em] text-accent-text">{{ 'welcome.ready' | t }}</span>
                <h1 class="font-display text-[28px] font-bold leading-tight">{{ tpl.title }}</h1>
                @if (tpl.description) { <p class="text-base text-muted">{{ tpl.description }}</p> }
              </div>
              <ul class="overflow-hidden rounded-[20px] bg-surface">
                @for (d of tpl.days; track $index) {
                  <li class="flex min-h-14 items-center gap-3.5 border-b border-line px-4 last:border-b-0">
                    <span class="w-8 font-display text-[13px] font-medium text-muted">{{ weekday(d.weekday) }}</span>
                    <span class="flex-1 text-base font-bold">{{ d.title }}</span>
                    <span class="text-sm text-muted">{{ 'welcome.exercises' | t: { n: d.exercises.length } }}</span>
                  </li>
                }
              </ul>
              <div class="flex items-start gap-3 rounded-2xl bg-soft p-3.5">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"
                     aria-hidden="true" class="shrink-0 text-accent-text"><circle cx="12" cy="12" r="9" /><path d="M12 8v5M12 16.5v.5" /></svg>
                <span class="text-sm leading-[1.45]">{{ 'welcome.weightsHint' | t }}</span>
              </div>
              <a routerLink="/program" class="self-start text-sm font-semibold text-muted underline underline-offset-4">{{ 'welcome.otherProgram' | t }}</a>
            } @else if (loadError(); as e) {
              <p role="alert" class="text-sm text-red-600">{{ e }}</p>
            } @else {
              <div class="h-64 animate-pulse rounded-[20px] bg-surface" [attr.aria-label]="'welcome.loading' | t"></div>
            }
          </section>
        }
      }

      <div class="mt-auto flex flex-col gap-2">
        @if (error(); as e) { <p role="alert" class="text-sm text-red-600">{{ e }}</p> }
        <button type="button" (click)="next()" [disabled]="!canNext() || pending()"
                class="h-[60px] rounded-[18px] bg-accent text-lg font-extrabold text-on-accent disabled:opacity-40">
          {{ (step() === 3 && !norm() ? 'welcome.skip' : step() < last ? 'welcome.next' : pending() ? 'welcome.creating' : 'welcome.start') | t }}
        </button>
      </div>
    </main>
  `,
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
