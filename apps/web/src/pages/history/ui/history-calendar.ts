// apps/web/src/pages/history/ui/history-calendar.ts — вкладка «Календарь»: месяц со стрелками, тренировки кругами,
// попадание в норму ккал точками; тап по дню — шторка с итогом дня.
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { kcalStatus, type CalendarDay } from '@tracker/domain';
import { BodyMetricRepository, SupabaseBodyMetricRepository } from '@web/entities/body-metric';
import { MealRepository, SupabaseMealRepository } from '@web/entities/meal';
import { SupabaseWaterRepository, WaterRepository } from '@web/entities/water';
import { LOCALE, t, TPipe } from '@web/shared/i18n';
import { formatDateLabel, formatInt, formatKg, weekdayShort } from '@web/shared/lib/format';
import { UiSheet } from '@web/shared/ui';
import { CalendarStore } from '../model/calendar.store';

const MONTH = new Intl.DateTimeFormat(LOCALE, { month: 'long', year: 'numeric', timeZone: 'UTC' });
const LITERS = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 2 });
const LABEL = 'text-[10px] font-extrabold uppercase tracking-[0.06em] text-muted';
const TILE = 'flex min-w-0 flex-col gap-0.5 rounded-[18px] bg-surface px-3 py-2.5';
const ROW = 'flex items-center gap-3 rounded-[18px] bg-surface-2 p-3';
const ICON = 'flex size-10 shrink-0 items-center justify-center rounded-[12px]';
const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7];

@Component({
  selector: 'app-history-calendar',
  imports: [RouterLink, TPipe, UiSheet],
  providers: [
    CalendarStore,
    { provide: MealRepository, useClass: SupabaseMealRepository },
    { provide: WaterRepository, useClass: SupabaseWaterRepository },
    { provide: BodyMetricRepository, useClass: SupabaseBodyMetricRepository },
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let cal = store.calendar();
    <div class="flex flex-col gap-3">
      <div class="grid grid-cols-3 gap-2">
        <div class="${TILE}">
          <span class="${LABEL} truncate">🔥 {{ 'calendar.streak' | t }}</span>
          <span class="font-display text-xl font-bold leading-tight">{{ store.streak() ?? '—' }} <span class="text-xs font-semibold text-muted">{{ 'calendar.weeksShort' | t }}</span></span>
        </div>
        <div class="${TILE}">
          <span class="${LABEL} truncate">{{ 'calendar.workouts' | t }}</span>
          <span class="font-display text-xl font-bold leading-tight">{{ store.status() === 'ready' ? cal.workouts : '—' }}</span>
        </div>
        <div class="${TILE}">
          <span class="${LABEL} truncate">{{ 'calendar.inNorm' | t }}</span>
          <span class="font-display text-xl font-bold leading-tight">
            @if (store.kcalTarget() && store.status() === 'ready') { {{ cal.daysInNorm }} <span class="text-xs font-semibold text-muted">{{ 'calendar.daysShort' | t }}</span> } @else { — }
          </span>
        </div>
      </div>

      <section class="flex flex-col rounded-3xl bg-surface px-2.5 pt-3 pb-3" [attr.aria-label]="monthLabel()">
        <div class="flex items-center justify-between px-1 pb-2">
          <button type="button" class="flex size-11 items-center justify-center rounded-full bg-surface-2 text-ink" [attr.aria-label]="'calendar.prev' | t" (click)="store.shift(-1)">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>
          </button>
          <h2 class="font-display text-[17px] font-bold">{{ monthLabel() }}</h2>
          <button type="button" class="flex size-11 items-center justify-center rounded-full bg-surface-2 text-ink disabled:opacity-30"
                  [disabled]="store.isCurrentMonth()" [attr.aria-label]="'calendar.next' | t" (click)="store.shift(1)">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
          </button>
        </div>

        <div class="grid grid-cols-7 pb-1" aria-hidden="true">
          @for (d of weekdays; track d) { <span class="text-center text-[11px] font-extrabold uppercase text-muted">{{ wd(d) }}</span> }
        </div>

        @switch (store.status()) {
          @case ('loading') { <div class="mx-1 h-[288px] animate-pulse rounded-2xl bg-surface-2"></div> }
          @case ('error') {
            <p role="alert" class="px-2 py-6 text-sm text-red-600">{{ store.error() }}</p>
            <button type="button" class="mx-2 h-11 self-start rounded-[14px] bg-surface-2 px-4 font-bold" (click)="store.loadMonth(store.month())">{{ 'common.retry' | t }}</button>
          }
          @case ('ready') {
            <div class="grid grid-cols-7">
              @for (i of leading(); track i) { <span></span> }
              @for (d of cal.days; track d.date) {
                <button type="button" class="flex h-12 flex-col items-center justify-center gap-[3px] disabled:opacity-35"
                        [disabled]="d.isFuture" [attr.aria-label]="dayAria(d)" (click)="store.select(d.date)">
                  <span class="flex size-[34px] items-center justify-center rounded-full text-[15px] font-bold tabular-nums"
                        [class]="cellClass(d)">{{ d.day }}</span>
                  <span class="size-[5px] rounded-full" [class]="dotClass(d)" aria-hidden="true"></span>
                </button>
              }
            </div>
          }
        }

        <div class="flex flex-wrap gap-x-3.5 gap-y-1 px-1.5 pt-2.5 text-xs text-muted">
          <span class="flex items-center gap-1.5"><span class="size-3 rounded-full bg-accent"></span>{{ 'calendar.legendWorkout' | t }}</span>
          <span class="flex items-center gap-1.5"><span class="size-3 rounded-full ring-2 ring-inset ring-warm"></span>{{ 'calendar.legendDeload' | t }}</span>
          @if (store.kcalTarget()) {
            <span class="flex items-center gap-1.5"><span class="size-1.5 rounded-full bg-good-text"></span>{{ 'calendar.legendOk' | t }}</span>
            <span class="flex items-center gap-1.5"><span class="size-1.5 rounded-full bg-warm"></span>{{ 'calendar.legendOff' | t }}</span>
          }
        </div>
      </section>

      @if (!store.kcalTarget() && store.status() === 'ready') {
        <p class="rounded-[18px] bg-surface px-4 py-3 text-[13px] text-muted">{{ 'calendar.noTarget' | t }}</p>
      }
    </div>

    @if (store.day(); as day) {
      <ui-sheet [title]="dateLabel(day.date)" [subtitle]="daySubtitle()" (closed)="store.select(null)">
        <div class="flex flex-col gap-2.5">
          @for (w of day.workouts; track w.entry.workout.id) {
            <div class="${ROW}">
              <span class="${ICON} bg-accent text-on-accent" aria-hidden="true">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M3 12h2M19 12h2M7 7v10M17 7v10M7 12h10" /></svg>
              </span>
              <div class="flex min-w-0 flex-1 flex-col">
                <span class="font-extrabold">{{ 'calendar.workoutLine' | t: { exercises: w.entry.logs.length, sets: w.sets } }}</span>
                <span class="text-[13px] font-semibold text-muted">
                  {{ 'calendar.volume' | t: { kg: int(w.volumeKg) } }}@if (w.entry.workout.isDeload) { · {{ 'history.deload' | t }} }
                </span>
              </div>
              @if (w.entry.workout.dayId) {
                <a routerLink="/today" [queryParams]="{ date: w.entry.workout.date, day: w.entry.workout.dayId }"
                   class="flex h-11 shrink-0 items-center px-1 text-[13px] font-extrabold text-accent-text">{{ 'calendar.open' | t }}</a>
              }
            </div>
          }

          <div class="${ROW}">
            <span class="${ICON} bg-soft text-accent-text" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M7 3v8M5 3v5a2 2 0 004 0V3M7 11v10M17 3c-2 0-3 2-3 6s1 4 3 4v8" /></svg>
            </span>
            <div class="flex min-w-0 flex-1 flex-col gap-1">
              @if (day.kcal !== null) {
                <span class="font-extrabold tabular-nums">
                  {{ int(day.kcal) }}@if (store.kcalTarget(); as tg) { <span class="text-muted"> / {{ int(tg) }}</span> } {{ 'calendar.kcal' | t }}
                </span>
                <span class="text-[13px] font-semibold text-muted">{{ 'calendar.meals' | t: { n: day.mealCount } }}</span>
                @if (store.kcalTarget(); as tg) {
                  <span class="h-1.5 overflow-hidden rounded-full bg-track" aria-hidden="true">
                    <span class="block h-full rounded-full" [class]="kcalBar(day.kcal, tg)" [style.width.%]="pct(day.kcal, tg)"></span>
                  </span>
                }
              } @else {
                <span class="font-extrabold">{{ 'calendar.noFood' | t }}</span>
              }
            </div>
          </div>

          <div class="${ROW}">
            <span class="${ICON} bg-water/15 text-water" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round" aria-hidden="true"><path d="M12 3s6 6.5 6 11a6 6 0 01-12 0c0-4.5 6-11 6-11z" /></svg>
            </span>
            <div class="flex min-w-0 flex-1 flex-col">
              <span class="font-extrabold tabular-nums">{{ liters(day.waterMl) }} <span class="text-muted">/ {{ liters(day.waterTarget) }}</span> {{ 'calendar.liters' | t }}</span>
              @if (day.waterMl >= day.waterTarget) { <span class="text-[13px] font-semibold text-muted">{{ 'calendar.waterDone' | t }}</span> }
            </div>
          </div>

          @if (day.weightKg !== null) {
            <div class="${ROW}">
              <span class="${ICON} bg-surface text-ink" aria-hidden="true">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4" /><path d="M9 10l3-2 3 2" /></svg>
              </span>
              <span class="font-extrabold tabular-nums">{{ kg(day.weightKg) }} {{ 'common.kg' | t }}</span>
            </div>
          }
        </div>
      </ui-sheet>
    }
  `,
})
export class HistoryCalendar {
  protected readonly store = inject(CalendarStore);
  protected readonly weekdays = WEEKDAYS;
  protected readonly wd = weekdayShort;
  protected readonly int = formatInt;
  protected readonly kg = formatKg;
  protected readonly dateLabel = formatDateLabel;

  protected readonly monthLabel = computed(() => {
    const s = MONTH.format(new Date(`${this.store.month()}-01T00:00:00Z`));
    return s.charAt(0).toLocaleUpperCase(LOCALE) + s.slice(1); // «ноябрь 2026 г.» → «Ноябрь 2026 г.»
  });
  protected readonly leading = computed(() => Array.from({ length: this.store.calendar().leading }, (_, i) => i));

  protected readonly daySubtitle = computed(() => {
    const day = this.store.day();
    if (!day) return null;
    const titles = day.workouts.map((w) => w.entry.workout.dayTitle).filter(Boolean);
    return titles.length ? titles.join(' · ') : t('calendar.restDay');
  });

  protected cellClass(d: CalendarDay): string {
    const ring = d.isToday ? ' outline outline-2 outline-offset-2 outline-ink' : '';
    if (d.workout === 'normal') return 'bg-accent text-on-accent font-extrabold' + ring;
    if (d.workout === 'deload') return 'text-warm ring-2 ring-inset ring-warm' + ring;
    return (d.isToday ? 'text-accent-text' : 'text-ink') + ring;
  }

  protected dotClass(d: CalendarDay): string {
    if (d.kcalStatus === 'ok') return 'bg-good-text';
    if (d.kcalStatus === 'off') return 'bg-warm';
    return 'bg-transparent';
  }

  /** «26 ноября: тренировка, ккал в норме» — цвет без текста скринридер не прочитает */
  protected dayAria(d: CalendarDay): string {
    const parts = [formatDateLabel(d.date)];
    if (d.workout === 'normal') parts.push(t('calendar.legendWorkout'));
    if (d.workout === 'deload') parts.push(t('calendar.legendDeload'));
    if (d.kcalStatus === 'ok') parts.push(t('calendar.legendOk'));
    if (d.kcalStatus === 'off') parts.push(t('calendar.legendOff'));
    return parts.join(', ');
  }

  protected liters(ml: number): string {
    return LITERS.format(ml / 1000);
  }

  protected pct(kcal: number, target: number): number {
    return Math.min(100, Math.round((kcal / target) * 100));
  }

  protected kcalBar(kcal: number, target: number): string {
    return kcalStatus(kcal, target) === 'ok' ? 'bg-good-text' : 'bg-warm';
  }
}
