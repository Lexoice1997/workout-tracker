// apps/web/src/pages/welcome/ui/welcome.page.ts — знакомство: цель, дни, опыт → готовая программа
import { ChangeDetectionStrategy, Component, computed, inject, type OnInit, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  ProgramRepository, SupabaseProgramRepository, type ProgramTemplate, type TrainingPreferences,
} from '@web/entities/program';
import { TPipe, type TKey } from '@web/shared/i18n';
import { weekdayShort } from '@web/shared/lib/format';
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

const OPTION =
  'flex flex-col gap-1 rounded-[18px] border-2 p-4 text-left text-ink transition-colors ' +
  'border-transparent bg-surface aria-checked:border-accent aria-checked:bg-soft';
const TITLE = 'font-display text-[26px] font-bold leading-tight';

@Component({
  selector: 'app-welcome-page',
  imports: [RouterLink, TPipe],
  providers: [{ provide: ProgramRepository, useClass: SupabaseProgramRepository }],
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
        <div class="grid flex-1 grid-cols-4 gap-1.5" aria-hidden="true">
          @for (i of [0, 1, 2, 3]; track i) {
            <span class="h-1.5 rounded-full" [class]="i <= step() ? 'bg-accent' : 'bg-track'"></span>
          }
        </div>
        <span class="text-sm font-bold text-muted">{{ step() < 3 ? ('welcome.stepOf' | t: { step: step() + 1, total: 3 }) : ('welcome.done' | t) }}</span>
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
          {{ (step() < 3 ? 'welcome.next' : pending() ? 'welcome.creating' : 'welcome.start') | t }}
        </button>
      </div>
    </main>
  `,
})
export class WelcomePage implements OnInit {
  private readonly repo = inject(ProgramRepository);
  private readonly router = inject(Router);

  protected readonly goals = GOALS;
  protected readonly days = DAYS;
  protected readonly levels = LEVELS;
  protected readonly weekday = weekdayShort;

  protected readonly step = signal(0);
  protected readonly goal = signal<Goal | null>(null);
  protected readonly daysPerWeek = signal<number | null>(null);
  protected readonly experience = signal<Experience | null>(null);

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

  protected back(): void {
    this.error.set(null);
    this.step.update((s) => Math.max(0, s - 1));
  }

  protected async next(): Promise<void> {
    if (!this.canNext() || this.pending()) return;
    if (this.step() < 3) {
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
      await this.repo.createFromTemplate(t.id, todayLocal());
      await this.router.navigateByUrl('/today', { replaceUrl: true });
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : String(e));
    } finally {
      this.pending.set(false);
    }
  }
}
