// apps/web/src/pages/profile/ui/profile.page.ts — «Профиль»: кто ты, три цифры и всё, что не тренировка и не питание
import { ChangeDetectionStrategy, Component, computed, inject, type OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { cycleWeek, trainingStreak } from '@tracker/domain';
import { BodyMetricRepository, SupabaseBodyMetricRepository } from '@web/entities/body-metric';
import { ProfileSettings } from '@web/entities/profile';
import { SessionStore } from '@web/entities/session';
import { SupabaseWorkoutRepository, WorkoutRepository } from '@web/entities/workout';
import { LOCALE, t, TPipe, type TKey } from '@web/shared/i18n';
import { formatKg } from '@web/shared/lib/format';
import { todayLocal } from '@web/shared/lib/local-date';

const GEAR =
  'M12 15a3 3 0 1 0 0-6a3 3 0 0 0 0 6zM19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z';

interface Row {
  readonly path: string;
  readonly label: TKey;
  readonly icon: string;
}

interface Stats {
  readonly total: number | null;
  readonly weeks: number | null;
  readonly weightKg: number | null;
  /** «неделя 3 из 6» у программы */
  readonly week: { readonly n: number; readonly of: number } | null;
}

const value = <T,>(r: PromiseSettledResult<T>): T | null => (r.status === 'fulfilled' ? r.value : null);

@Component({
  selector: 'app-profile-page',
  imports: [RouterLink, TPipe],
  providers: [
    { provide: WorkoutRepository, useClass: SupabaseWorkoutRepository },
    { provide: BodyMetricRepository, useClass: SupabaseBodyMetricRepository },
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './profile.page.html',
})
export class ProfilePage implements OnInit {
  protected readonly session = inject(SessionStore);
  private readonly profile = inject(ProfileSettings);
  private readonly workouts = inject(WorkoutRepository);
  private readonly metrics = inject(BodyMetricRepository);

  protected readonly gear = GEAR;
  protected readonly kg = formatKg;
  protected readonly stats = signal<Stats | null>(null);

  protected readonly training: readonly Row[] = [
    { path: '/report', label: 'profile.report', icon: 'M7 3h10v18H7zM10 8h4M10 12h4M10 16h2' },
    { path: '/records', label: 'profile.records', icon: 'M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3' },
    { path: '/progress', label: 'profile.progress', icon: 'M3 17l6-6 4 4 8-8M15 7h6v6' },
    { path: '/history', label: 'profile.history', icon: 'M8 6h13M8 12h13M8 18h13M3 6h1M3 12h1M3 18h1' },
    { path: '/program', label: 'profile.program', icon: 'M4 6h16M4 12h10M4 18h7' },
  ];

  /** Имя из настроек, иначе из Telegram, иначе начало почты */
  protected readonly name = computed(
    () => this.profile.settings().displayName ?? this.session.firstName() ?? this.session.email()?.split('@')[0] ?? t('profile.fallbackName'),
  );
  protected readonly letter = computed(() => this.name().charAt(0).toLocaleUpperCase(LOCALE) || '?');

  async ngOnInit(): Promise<void> {
    void this.profile.load();
    const today = todayLocal();
    // каждая цифра сама по себе: не загрузились замеры — тренировки всё равно видно
    const [program, dates, metrics] = await Promise.allSettled([
      this.workouts.activeProgram(),
      this.workouts.workoutDates('2000-01-01'),
      this.metrics.list(),
    ]);
    const p = value(program);
    const d = value(dates);
    const start = p?.cycleStart ?? null;
    const w = start ? cycleWeek(start, today) : null;
    this.stats.set({
      total: d?.length ?? null,
      weeks: d && p?.days.length ? trainingStreak(d, p.days.length, today).weeks : d ? 0 : null,
      weightKg: value(metrics)?.find((m) => m.weightKg !== null)?.weightKg ?? null,
      week: p && w !== null && w >= 1 ? { n: ((w - 1) % p.deloadEvery) + 1, of: p.deloadEvery } : null,
    });
  }
}
