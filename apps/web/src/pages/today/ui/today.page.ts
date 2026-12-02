// apps/web/src/pages/today/ui/today.page.ts — «Сегодня»: приветствие, серия, совет тренера, карточка дня
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, type OnInit } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ProfileSettings } from '@web/entities/profile';
import { SessionStore } from '@web/entities/session';
import { DayPlanStore, OfflineWorkoutRepository, WorkoutRepository } from '@web/entities/workout';
import { LOCALE, t, TPipe } from '@web/shared/i18n';
import { formatKg, formatScheme, weekdayShort } from '@web/shared/lib/format';
import { UiButton } from '@web/shared/ui';

const WEEKDAY = new Intl.DateTimeFormat(LOCALE, { weekday: 'long', timeZone: 'UTC' });
const LABEL = 'text-xs font-extrabold uppercase tracking-[0.06em]';
/** «Жим лёжа» → «жим лёжа»; аббревиатуру в начале («EZ-bar…») не трогаем */
const lowerFirst = (s: string) => (/^\p{Lu}{2}/u.test(s) ? s : s.charAt(0).toLocaleLowerCase(LOCALE) + s.slice(1));
/** Пометка в скобках в конце названия дня: «Низ A (тяжёлый)», «Lower A (heavy)» */
const DAY_TAG = /\s*\(([^)]+)\)\s*$/;

@Component({
  selector: 'app-today-page',
  imports: [RouterLink, TPipe, UiButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // Стор и реализация репозитория живут, пока открыт экран. Здесь, а не в providers роута:
  // статический импорт в app.routes.ts затащил бы код экрана в начальный бандл.
  // Offline-декоратор: без сети подходы уходят в очередь IndexedDB (Dexie) и досылаются сами.
  providers: [DayPlanStore, { provide: WorkoutRepository, useClass: OfflineWorkoutRepository }],
  template: `
    <div class="mx-auto flex max-w-xl flex-col gap-3.5">
      <header class="flex min-w-0 flex-col gap-0.5">
        <h1 class="truncate font-display text-2xl font-bold">{{ greeting() }}</h1>
        <span class="text-[15px] text-muted">{{ weekdayLabel() }}@if (store.isDeload()) { · {{ 'today.deload' | t }} }</span>
      </header>

      @switch (store.programStatus()) {
        @case ('loading') {
          <div class="h-20 animate-pulse rounded-[20px] bg-surface"></div>
          <div class="h-72 animate-pulse rounded-3xl bg-surface" [attr.aria-label]="'common.loading' | t"></div>
        }
        @case ('empty') {
          <!-- нет программы: обычно сразу уводим на знакомство; здесь — если открыли запись за прошлую дату -->
          <section class="flex flex-col gap-3 rounded-3xl bg-surface p-5">
            <h2 class="font-display text-xl font-bold">{{ 'today.noProgramTitle' | t }}</h2>
            <p class="text-sm text-muted">{{ 'today.noProgramText' | t }}</p>
            <a uiButton routerLink="/welcome">{{ 'today.pickProgram' | t }}</a>
          </section>
        }
        @case ('error') {
          <section class="flex flex-col gap-3 rounded-3xl bg-surface p-5">
            <h2 class="font-display text-xl font-bold">{{ 'today.loadFailed' | t }}</h2>
            <p class="text-sm text-red-600">{{ store.error() }}</p>
            <button uiButton="secondary" size="md" type="button" class="self-start" (click)="store.retry()">{{ 'common.retry' | t }}</button>
          </section>
        }
        @case ('ready') {
          @if (store.isPastDate()) {
            <p class="rounded-2xl bg-amber-100 px-4 py-3 text-sm text-amber-950">
              {{ 'today.editingPast' | t: { date: store.date() } }} <a routerLink="/today" class="font-bold underline">{{ 'today.backToToday' | t }}</a>
            </p>
          } @else if (store.streak(); as s) {
            <section [attr.aria-label]="'today.streakLabel' | t" class="flex items-center gap-3.5 rounded-[20px] bg-surface px-4 py-3.5">
              <span class="flex size-11 shrink-0 items-center justify-center rounded-[14px] bg-warm-soft text-warm">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3c1 3 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5 0 2 1 3 2 3 0-3-1-5 1-8.5z" /></svg>
              </span>
              <div class="flex flex-1 flex-col gap-1.5">
                <span class="text-[15px] font-extrabold">{{ s.weeks ? ('today.streakWeeks' | t: { n: s.weeks }) : ('today.streakStart' | t) }}</span>
                <div class="grid grid-cols-6 gap-1" aria-hidden="true">
                  @for (ok of s.recent; track $index) {
                    <span class="h-1.5 rounded-full" [class]="ok ? 'bg-accent' : 'bg-track'"></span>
                  }
                </div>
                <span class="text-[13px] text-muted">{{ (s.thisWeek === 0 ? 'today.thisWeekFirst' : 'today.thisWeek') | t: { done: s.thisWeek, total: s.perWeek } }}</span>
              </div>
            </section>
          }

          @if (store.dayStatus() === 'ready') {
            @if (store.tip(); as tip) {
              @if (!finished()) {
                <section [attr.aria-label]="'today.tipLabel' | t" class="flex flex-col gap-1.5 rounded-[20px] bg-accent px-[18px] py-4 text-on-accent">
                  <span class="${LABEL} text-on-accent-muted">{{ 'today.tipLabel' | t }}</span>
                  <p class="text-base font-bold leading-snug">{{ tip }}</p>
                </section>
              }
            }
          }

          <section [attr.aria-label]="'today.workoutLabel' | t" class="flex flex-col gap-3.5 rounded-3xl bg-surface p-[18px]">
            <div class="flex items-start justify-between gap-3">
              <div class="flex min-w-0 flex-col gap-0.5">
                @if (!store.isToday() && !store.isPastDate()) {
                  <span class="${LABEL} text-muted">{{ (store.isRestDay() ? 'today.restDayNext' : 'today.otherDay') | t }} · {{ weekday(store.day()?.weekday ?? null) }}</span>
                }
                <h2 class="font-display text-[26px] font-bold leading-tight">{{ dayTitle() }}</h2>
                @if (store.dayStatus() === 'ready') {
                  <span class="text-sm text-muted">{{ 'today.exercises' | t: { n: store.cards().length } }} · {{ 'today.minutes' | t: { n: store.minutes() } }}</span>
                }
              </div>
              @if (badge(); as b) {
                <span class="shrink-0 rounded-full border-[1.5px] border-accent-text px-3 py-1.5 text-[13px] font-extrabold text-accent-text">{{ b }}</span>
              }
            </div>

            @switch (store.dayStatus()) {
              @case ('loading') {
                <div class="h-24 animate-pulse rounded-[18px] bg-surface-2"></div>
              }
              @case ('error') {
                <p class="text-sm text-red-600">{{ store.error() }}</p>
                <button uiButton="secondary" size="md" type="button" class="self-start" (click)="store.retry()">{{ 'common.retry' | t }}</button>
              }
              @case ('ready') {
                @if (store.mainCard(); as m) {
                  <div class="flex flex-col gap-1.5 rounded-[18px] bg-surface-2 p-3.5">
                    <span class="${LABEL} text-muted">{{ 'today.main' | t: { name: lower(m.slot.name) } }}</span>
                    <div class="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                      @if (m.plan.weightKg !== null) {
                        <span class="font-display text-[44px] font-bold leading-none text-accent-text">{{ kg(m.plan.weightKg) }}<span class="ml-1 text-base">{{ 'common.kg' | t }}</span></span>
                      } @else {
                        <span class="font-display text-2xl font-bold leading-none text-accent-text">{{ (m.slot.stepKg === null ? 'today.bodyweight' : 'today.pickWeight') | t }}</span>
                      }
                      <span class="font-display text-xl font-medium">{{ scheme(m.plan.sets, m.slot.repMin, m.slot.repMax) }}</span>
                    </div>
                  </div>
                }
                @if (rest()) { <span class="text-sm text-muted">{{ 'today.next' | t: { list: rest() } }}</span> }

                @if (finished()) {
                  <div role="status" class="flex flex-col gap-1 rounded-[18px] bg-good-bg p-4 text-good-text">
                    <span class="${LABEL} text-good-label">{{ 'today.finished' | t }}</span>
                    <span class="text-[15px] font-semibold">{{ 'today.logged' | t: { done: store.loggedCount(), total: store.cards().length } }}{{ cardio() }}</span>
                  </div>
                  <a uiButton="secondary" [routerLink]="['/workout']" [queryParams]="workoutParams()">{{ 'today.openLog' | t }}</a>
                } @else if (store.cards().length) {
                  <a uiButton [routerLink]="['/workout']" [queryParams]="workoutParams()" class="gap-2.5">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l12-7.5z" /></svg>
                    {{ store.loggedCount() ? ('today.resume' | t: { done: store.loggedCount(), total: store.cards().length }) : ('today.start' | t) }}
                  </a>
                } @else {
                  <p class="text-sm text-muted">{{ 'today.noExercises' | t }} <a routerLink="/program" class="font-bold underline">{{ 'common.add' | t }}</a></p>
                }
              }
            }
          </section>

          @if ((store.program()?.days?.length ?? 0) > 1) {
            <nav [attr.aria-label]="'today.otherDayNav' | t" class="flex flex-col gap-2">
              <span class="${LABEL} px-1 text-muted">{{ 'today.otherDay' | t }}</span>
              <div class="flex gap-2">
                @for (d of store.program()?.days ?? []; track d.id) {
                  <button type="button" (click)="store.selectDay(d.id)" [attr.aria-pressed]="d.id === store.dayId()"
                          [attr.aria-label]="d.title"
                          class="h-11 flex-1 rounded-full bg-surface text-sm font-bold text-ink aria-pressed:bg-ink aria-pressed:text-bg">
                    {{ weekday(d.weekday) }}
                  </button>
                }
              </div>
            </nav>
          }

          <a routerLink="/program" class="self-center py-2 text-sm font-semibold text-muted underline-offset-4 hover:underline">{{ 'today.programLink' | t }}</a>
        }
      }
    </div>
  `,
})
export class TodayPage implements OnInit {
  protected readonly store = inject(DayPlanStore);
  private readonly session = inject(SessionStore);
  private readonly profile = inject(ProfileSettings);
  private readonly router = inject(Router);

  /** ?date=2026-11-07&day=<id> — открыть запись за другой день (из истории). Биндинг через withComponentInputBinding */
  readonly date = input<string>();
  readonly day = input<string>();

  protected readonly kg = formatKg;
  protected readonly scheme = formatScheme;
  protected readonly weekday = weekdayShort;
  protected readonly lower = lowerFirst;

  constructor() {
    // Новый пользователь без программы — сразу на знакомство (но не при правке прошлой записи)
    effect(() => {
      if (this.store.programStatus() === 'empty' && !this.store.isPastDate()) {
        void this.router.navigateByUrl('/welcome', { replaceUrl: true });
      }
    });
  }

  ngOnInit(): void {
    void this.profile.load(); // имя для приветствия
    const date = this.date();
    this.store.load({ date: date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : undefined, dayId: this.day(), streak: true });
  }

  protected readonly greeting = computed(() => {
    const name = this.profile.settings().displayName ?? this.session.firstName();
    return name ? t('today.greeting', { name }) : t('today.greetingNoName');
  });

  protected readonly weekdayLabel = computed(() => {
    const w = WEEKDAY.format(new Date(`${this.store.date()}T00:00:00Z`));
    return w.charAt(0).toLocaleUpperCase(LOCALE) + w.slice(1);
  });

  /** «Низ A (тяжёлый)» → заголовок «Низ A» + бейдж «тяжёлый». Название уже переведено (tc), пометка — любая в скобках */
  protected readonly dayTitle = computed(() => (this.store.day()?.title ?? '').replace(DAY_TAG, ''));
  protected readonly badge = computed(() => {
    if (this.store.isDeload()) return t('today.deload');
    return DAY_TAG.exec(this.store.day()?.title ?? '')?.[1]?.toLocaleLowerCase(LOCALE) ?? null;
  });

  protected readonly rest = computed(() => {
    const main = this.store.mainCard()?.slot.id;
    return this.store.cards().filter((c) => c.slot.id !== main).map((c) => lowerFirst(c.slot.name)).join(', ');
  });

  protected readonly finished = computed(() => this.store.workout()?.finishedAt != null);
  protected readonly cardio = computed(() => {
    const min = this.store.workout()?.cardioMin;
    return min ? ` · ${t('today.cardio', { n: min })}` : '';
  });

  protected readonly workoutParams = computed(() => ({
    day: this.store.dayId(),
    date: this.store.isPastDate() ? this.store.date() : null, // null — параметр не попадёт в URL
  }));
}
