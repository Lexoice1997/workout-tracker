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

const LABEL = 'px-1 text-xs font-extrabold uppercase tracking-[0.06em] text-muted';
const ROW = 'flex min-h-14 items-center gap-3 px-4 py-2 hover:bg-surface-2';
const ICON = 'flex size-9 shrink-0 items-center justify-center rounded-[11px] bg-surface-2 text-ink';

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
  template: `
    <div class="mx-auto flex max-w-xl flex-col gap-5">
      <header class="flex items-center gap-3.5">
        <span class="flex size-16 shrink-0 items-center justify-center rounded-full bg-accent font-display text-[28px] font-bold text-on-accent" aria-hidden="true">{{ letter() }}</span>
        <div class="flex min-w-0 flex-1 flex-col gap-0.5">
          <h1 class="truncate font-display text-2xl font-bold">{{ name() }}</h1>
          <span class="truncate text-[15px] text-muted">{{ session.email() }}</span>
        </div>
        <a routerLink="/settings" [attr.aria-label]="'profile.settings' | t" class="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface text-ink hover:bg-surface-2">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path [attr.d]="gear" /></svg>
        </a>
      </header>

      <section [attr.aria-label]="'profile.totals' | t" class="grid grid-cols-3 gap-2.5">
        @let s = stats();
        <div class="flex flex-col gap-1 rounded-[20px] bg-surface px-3.5 py-3">
          <span class="font-display text-[28px] font-bold leading-none" [class.animate-pulse]="!s">{{ s ? (s.total ?? '—') : '…' }}</span>
          <span class="text-xs font-semibold leading-tight text-muted">{{ 'profile.workouts' | t: { n: s?.total ?? 0 } }}</span>
        </div>
        <div class="flex flex-col gap-1 rounded-[20px] bg-surface px-3.5 py-3">
          <span class="font-display text-[28px] font-bold leading-none" [class.animate-pulse]="!s">{{ s ? (s.weeks ?? '—') : '…' }}</span>
          <span class="text-xs font-semibold leading-tight text-muted">{{ 'profile.weeksNoMiss' | t: { n: s?.weeks ?? 0 } }}</span>
        </div>
        <a routerLink="/body" class="flex flex-col gap-1 rounded-[20px] bg-surface px-3.5 py-3 hover:bg-surface-2">
          <span class="font-display text-[28px] font-bold leading-none" [class.animate-pulse]="!s">
            @if (s?.weightKg; as w) { {{ kg(w) }}<span class="ml-0.5 text-sm">{{ 'common.kg' | t }}</span> } @else { {{ s ? '—' : '…' }} }
          </span>
          <span class="text-xs font-semibold leading-tight text-muted">{{ (s && s.weightKg === null ? 'profile.logWeight' : 'profile.weightNow') | t }}</span>
        </a>
      </section>

      <section class="flex flex-col gap-2" aria-labelledby="profile-training">
        <h2 id="profile-training" class="${LABEL}">{{ 'profile.training' | t }}</h2>
        <nav aria-labelledby="profile-training" class="flex flex-col divide-y divide-line overflow-hidden rounded-[20px] bg-surface">
          @for (r of training; track r.path) {
            <a [routerLink]="r.path" class="${ROW}">
              <span class="${ICON}"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path [attr.d]="r.icon" /></svg></span>
              <span class="flex-1 text-[15px] font-semibold">{{ r.label | t }}</span>
              @if (r.path === '/program' && stats()?.week; as w) {
                <span class="text-sm text-muted">{{ 'profile.programWeek' | t: { n: w.n, of: w.of } }}</span>
              }
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true" class="shrink-0 text-muted"><path d="M9 6l6 6-6 6" /></svg>
            </a>
          }
        </nav>
      </section>

      <section class="flex flex-col gap-2" aria-labelledby="profile-body">
        <h2 id="profile-body" class="${LABEL}">{{ 'profile.body' | t }}</h2>
        <nav aria-labelledby="profile-body" class="flex flex-col overflow-hidden rounded-[20px] bg-surface">
          <a routerLink="/body" class="${ROW}">
            <span class="${ICON}"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8h18v8H3zM7 8v3M11 8v4M15 8v3M19 8v4" /></svg></span>
            <span class="flex-1 text-[15px] font-semibold">{{ 'profile.measurements' | t }}</span>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true" class="shrink-0 text-muted"><path d="M9 6l6 6-6 6" /></svg>
          </a>
        </nav>
      </section>

      <section class="flex flex-col gap-2" aria-labelledby="profile-app">
        <h2 id="profile-app" class="${LABEL}">{{ 'profile.app' | t }}</h2>
        <nav aria-labelledby="profile-app" class="flex flex-col overflow-hidden rounded-[20px] bg-surface">
          <a routerLink="/settings" class="${ROW}">
            <span class="${ICON}"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path [attr.d]="gear" /></svg></span>
            <span class="flex-1 text-[15px] font-semibold">{{ 'profile.settings' | t }}</span>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true" class="shrink-0 text-muted"><path d="M9 6l6 6-6 6" /></svg>
          </a>
        </nav>
      </section>
    </div>
  `,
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
