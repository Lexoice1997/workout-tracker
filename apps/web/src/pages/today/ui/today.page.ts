// apps/web/src/pages/today/ui/today.page.ts — «Сегодня»: приветствие, серия, совет тренера, карточка дня
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, type OnInit } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { SessionStore } from '@web/entities/session';
import { DayPlanStore, OfflineWorkoutRepository, WorkoutRepository } from '@web/entities/workout';
import { formatKg, formatScheme, weekdayShort } from '@web/shared/lib/format';
import { UiButton } from '@web/shared/ui';

const WEEKDAY = new Intl.DateTimeFormat('ru-RU', { weekday: 'long', timeZone: 'UTC' });
const LABEL = 'text-xs font-extrabold uppercase tracking-[0.06em]';
const lowerFirst = (s: string) => s.charAt(0).toLocaleLowerCase('ru') + s.slice(1);

/** «5 недель», «1 неделю», «2 недели» — для «N … без пропусков» */
function weeksWord(n: number): string {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return `${n} неделя`;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return `${n} недели`;
  return `${n} недель`;
}

@Component({
  selector: 'app-today-page',
  imports: [RouterLink, UiButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // Стор и реализация репозитория живут, пока открыт экран. Здесь, а не в providers роута:
  // статический импорт в app.routes.ts затащил бы код экрана в начальный бандл.
  // Offline-декоратор: без сети подходы уходят в очередь IndexedDB (Dexie) и досылаются сами.
  providers: [DayPlanStore, { provide: WorkoutRepository, useClass: OfflineWorkoutRepository }],
  template: `
    <div class="mx-auto flex max-w-xl flex-col gap-3.5">
      <header class="flex items-center justify-between gap-3">
        <div class="flex min-w-0 flex-col gap-0.5">
          <h1 class="truncate font-display text-2xl font-bold">{{ greeting() }}</h1>
          <span class="text-[15px] text-muted">
            {{ weekdayLabel() }}@if (store.weekInCycle(); as w) { · неделя {{ w }} из {{ store.deloadEvery() }} }@if (store.isDeload()) { · разгрузка }
          </span>
        </div>
        <a routerLink="/more" aria-label="Профиль и настройки"
           class="flex size-11 shrink-0 items-center justify-center rounded-full bg-soft text-accent-text">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></svg>
        </a>
      </header>

      @switch (store.programStatus()) {
        @case ('loading') {
          <div class="h-20 animate-pulse rounded-[20px] bg-surface"></div>
          <div class="h-72 animate-pulse rounded-3xl bg-surface" aria-label="Загрузка"></div>
        }
        @case ('empty') {
          <!-- нет программы: обычно сразу уводим на знакомство; здесь — если открыли запись за прошлую дату -->
          <section class="flex flex-col gap-3 rounded-3xl bg-surface p-5">
            <h2 class="font-display text-xl font-bold">Программы пока нет</h2>
            <p class="text-sm text-muted">Три вопроса — и подберём программу под твою цель.</p>
            <a uiButton routerLink="/welcome">Подобрать программу</a>
          </section>
        }
        @case ('error') {
          <section class="flex flex-col gap-3 rounded-3xl bg-surface p-5">
            <h2 class="font-display text-xl font-bold">Не удалось загрузить</h2>
            <p class="text-sm text-red-600">{{ store.error() }}</p>
            <button uiButton="secondary" size="md" type="button" class="self-start" (click)="store.retry()">Повторить</button>
          </section>
        }
        @case ('ready') {
          @if (store.isPastDate()) {
            <p class="rounded-2xl bg-amber-100 px-4 py-3 text-sm text-amber-950">
              Правка записи за {{ store.date() }}. <a routerLink="/today" class="font-bold underline">К сегодняшней</a>
            </p>
          } @else if (store.streak(); as s) {
            <section aria-label="Серия" class="flex items-center gap-3.5 rounded-[20px] bg-surface px-4 py-3.5">
              <span class="flex size-11 shrink-0 items-center justify-center rounded-[14px] bg-warm-soft text-warm">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3c1 3 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5 0 2 1 3 2 3 0-3-1-5 1-8.5z" /></svg>
              </span>
              <div class="flex flex-1 flex-col gap-1.5">
                <span class="text-[15px] font-extrabold">{{ s.weeks ? weeks(s.weeks) + ' без пропусков' : 'Начни серию на этой неделе' }}</span>
                <div class="grid grid-cols-6 gap-1" aria-hidden="true">
                  @for (ok of s.recent; track $index) {
                    <span class="h-1.5 rounded-full" [class]="ok ? 'bg-accent' : 'bg-track'"></span>
                  }
                </div>
                <span class="text-[13px] text-muted">На этой неделе {{ s.thisWeek }} из {{ s.perWeek }}{{ s.thisWeek === 0 ? ' — сегодня первая' : '' }}</span>
              </div>
            </section>
          }

          @if (store.dayStatus() === 'ready') {
            @if (store.tip(); as tip) {
              @if (!finished()) {
                <section aria-label="Совет на сегодня" class="flex flex-col gap-1.5 rounded-[20px] bg-accent px-[18px] py-4 text-on-accent">
                  <span class="${LABEL} text-on-accent-muted">Совет на сегодня</span>
                  <p class="text-base font-bold leading-snug">{{ tip }}</p>
                </section>
              }
            }
          }

          <section aria-label="Тренировка" class="flex flex-col gap-3.5 rounded-3xl bg-surface p-[18px]">
            <div class="flex items-start justify-between gap-3">
              <div class="flex min-w-0 flex-col gap-0.5">
                @if (!store.isToday() && !store.isPastDate()) {
                  <span class="${LABEL} text-muted">{{ store.isRestDay() ? 'Сегодня отдых · ближайшая' : 'Другой день' }} · {{ weekday(store.day()?.weekday ?? null) }}</span>
                }
                <h2 class="font-display text-[26px] font-bold leading-tight">{{ dayTitle() }}</h2>
                @if (store.dayStatus() === 'ready') {
                  <span class="text-sm text-muted">{{ store.cards().length }} {{ exercisesWord(store.cards().length) }} · ~{{ store.minutes() }} мин</span>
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
                <button uiButton="secondary" size="md" type="button" class="self-start" (click)="store.retry()">Повторить</button>
              }
              @case ('ready') {
                @if (store.mainCard(); as m) {
                  <div class="flex flex-col gap-1.5 rounded-[18px] bg-surface-2 p-3.5">
                    <span class="${LABEL} text-muted">Главное · {{ lower(m.slot.name) }}</span>
                    <div class="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                      @if (m.plan.weightKg !== null) {
                        <span class="font-display text-[44px] font-bold leading-none text-accent-text">{{ kg(m.plan.weightKg) }}<span class="ml-1 text-base">кг</span></span>
                      } @else {
                        <span class="font-display text-2xl font-bold leading-none text-accent-text">{{ m.slot.stepKg === null ? 'свой вес' : 'подберём вес' }}</span>
                      }
                      <span class="font-display text-xl font-medium">{{ scheme(m.plan.sets, m.slot.repMin, m.slot.repMax) }}</span>
                    </div>
                  </div>
                }
                @if (rest()) { <span class="text-sm text-muted">Дальше: {{ rest() }}</span> }

                @if (finished()) {
                  <div role="status" class="flex flex-col gap-1 rounded-[18px] bg-good-bg p-4 text-good-text">
                    <span class="${LABEL} text-good-label">Тренировка завершена</span>
                    <span class="text-[15px] font-semibold">Записано {{ store.loggedCount() }} из {{ store.cards().length }}{{ cardio() }}</span>
                  </div>
                  <a uiButton="secondary" [routerLink]="['/workout']" [queryParams]="workoutParams()">Открыть запись</a>
                } @else if (store.cards().length) {
                  <a uiButton [routerLink]="['/workout']" [queryParams]="workoutParams()" class="gap-2.5">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l12-7.5z" /></svg>
                    {{ store.loggedCount() ? 'Продолжить · ' + store.loggedCount() + ' из ' + store.cards().length : 'Поехали' }}
                  </a>
                } @else {
                  <p class="text-sm text-muted">В этом дне нет упражнений. <a routerLink="/program" class="font-bold underline">Добавить</a></p>
                }
              }
            }
          </section>

          @if ((store.program()?.days?.length ?? 0) > 1) {
            <nav aria-label="Другой день программы" class="flex flex-col gap-2">
              <span class="${LABEL} px-1 text-muted">Другой день</span>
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

          <a routerLink="/program" class="self-center py-2 text-sm font-semibold text-muted underline-offset-4 hover:underline">Программа и упражнения</a>
        }
      }
    </div>
  `,
})
export class TodayPage implements OnInit {
  protected readonly store = inject(DayPlanStore);
  private readonly session = inject(SessionStore);
  private readonly router = inject(Router);

  /** ?date=2026-11-07&day=<id> — открыть запись за другой день (из истории). Биндинг через withComponentInputBinding */
  readonly date = input<string>();
  readonly day = input<string>();

  protected readonly kg = formatKg;
  protected readonly scheme = formatScheme;
  protected readonly weekday = weekdayShort;
  protected readonly weeks = weeksWord;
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
    const date = this.date();
    this.store.load({ date: date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : undefined, dayId: this.day(), streak: true });
  }

  protected readonly greeting = computed(() => {
    const name = this.session.firstName();
    return name ? `Привет, ${name}!` : 'Привет!';
  });

  protected readonly weekdayLabel = computed(() => {
    const w = WEEKDAY.format(new Date(`${this.store.date()}T00:00:00Z`));
    return w.charAt(0).toLocaleUpperCase('ru') + w.slice(1);
  });

  /** «Низ A (тяжёлый)» → заголовок «Низ A» + бейдж «тяжёлый» */
  protected readonly dayTitle = computed(() => (this.store.day()?.title ?? '').replace(/\s*\((тяжёлый|объём)\)\s*$/i, ''));
  protected readonly badge = computed(() => {
    if (this.store.isDeload()) return 'разгрузка';
    return /\((тяжёлый|объём)\)\s*$/i.exec(this.store.day()?.title ?? '')?.[1]?.toLocaleLowerCase('ru') ?? null;
  });

  protected readonly rest = computed(() => {
    const main = this.store.mainCard()?.slot.id;
    return this.store.cards().filter((c) => c.slot.id !== main).map((c) => lowerFirst(c.slot.name)).join(', ');
  });

  protected readonly finished = computed(() => this.store.workout()?.finishedAt != null);
  protected readonly cardio = computed(() => {
    const min = this.store.workout()?.cardioMin;
    return min ? ` · кардио ${min} мин` : '';
  });

  protected readonly workoutParams = computed(() => ({
    day: this.store.dayId(),
    date: this.store.isPastDate() ? this.store.date() : null, // null — параметр не попадёт в URL
  }));

  protected exercisesWord(n: number): string {
    const m10 = n % 10, m100 = n % 100;
    if (m10 === 1 && m100 !== 11) return 'упражнение';
    if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return 'упражнения';
    return 'упражнений';
  }
}
