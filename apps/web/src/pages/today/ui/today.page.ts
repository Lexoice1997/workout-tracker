// apps/web/src/pages/today/ui/today.page.ts — «Сегодня»: цитата дня, приветствие, серия, совет тренера, карточка дня
import { Component, computed, effect, inject, input, type OnInit } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ProfileSettings } from '@web/entities/profile';
import { SessionStore } from '@web/entities/session';
import { dailyIndex } from '@tracker/domain';
import { DayPlanStore, OfflineWorkoutRepository, WorkoutRepository } from '@web/entities/workout';
import { dateFormat, LOCALE, t, TPipe, type TKey } from '@web/shared/i18n';
import { formatKg, formatScheme, weekdayShort } from '@web/shared/lib/format';
import { UiButton } from '@web/shared/ui';

const WEEKDAY = dateFormat({ weekday: 'long', timeZone: 'UTC' });
/** «Жим лёжа» → «жим лёжа»; аббревиатуру в начале («EZ-bar…») не трогаем */
const lowerFirst = (s: string) => (/^\p{Lu}{2}/u.test(s) ? s : s.charAt(0).toLocaleLowerCase(LOCALE) + s.slice(1));
/** Пометка в скобках в конце названия дня: «Низ A (тяжёлый)», «Lower A (heavy)» */
const DAY_TAG = /\s*\(([^)]+)\)\s*$/;
/** Цитаты дня — ключи, а не тексты: словарь грузится после импорта модуля */
const QUOTES: readonly TKey[] = [
  'today.quotes.q1', 'today.quotes.q2', 'today.quotes.q3', 'today.quotes.q4', 'today.quotes.q5',
  'today.quotes.q6', 'today.quotes.q7', 'today.quotes.q8', 'today.quotes.q9', 'today.quotes.q10',
  'today.quotes.q11', 'today.quotes.q12', 'today.quotes.q13', 'today.quotes.q14', 'today.quotes.q15',
  'today.quotes.q16', 'today.quotes.q17', 'today.quotes.q18', 'today.quotes.q19', 'today.quotes.q20',
];

@Component({
  selector: 'app-today-page',
  imports: [RouterLink, TPipe, UiButton],
  // Стор и реализация репозитория живут, пока открыт экран. Здесь, а не в providers роута:
  // статический импорт в app.routes.ts затащил бы код экрана в начальный бандл.
  // Offline-декоратор: без сети подходы уходят в очередь IndexedDB (Dexie) и досылаются сами.
  providers: [DayPlanStore, { provide: WorkoutRepository, useClass: OfflineWorkoutRepository }],
  templateUrl: './today.page.html',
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

  /** По дате экрана: весь день одна цитата, в записи за прошлый день — цитата того дня */
  protected readonly quote = computed(() => t(QUOTES[dailyIndex(this.store.date(), QUOTES.length)]));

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
