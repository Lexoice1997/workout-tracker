// apps/web/src/pages/settings/ui/telegram-notify.ts — «Напоминания в Telegram» в настройках.
// Подключить: код от сервера → t.me/<бот>?start=<код> → бот запоминает чат; пока ждём — опрашиваем статус.
// Подключено: что присылать (зал / еда) и во сколько; «Отключить».
import { ChangeDetectionStrategy, Component, DestroyRef, inject, type OnInit, signal } from '@angular/core';
import { NOTIFY_HOURS, ProfileSettings, TelegramLinkRepository, type UserSettings } from '@web/entities/profile';
import { environment } from '@web/shared/config';
import { TPipe, t } from '@web/shared/i18n';
import { openTelegramLink } from '@web/shared/lib/telegram';

const CARD = 'flex flex-col divide-y divide-line overflow-hidden rounded-[20px] bg-surface';
const ROW = 'flex min-h-14 items-center gap-3 px-4 py-2';
const POLL_MS = 3000;
const POLL_TRIES = 60; // ~3 минуты: дольше код всё равно мало кто держит открытым

type NotifyPatch = Partial<Pick<UserSettings, 'notifyWorkout' | 'notifyFood' | 'notifyWorkoutHour' | 'notifyFoodHour' | 'notifyWeekly'>>;

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
const hh = (h: number) => `${String(h).padStart(2, '0')}:00`;

@Component({
  selector: 'app-telegram-notify',
  imports: [TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let s = profile.settings();
    @switch (linked()) {
      @case (null) {
        <div class="h-24 animate-pulse rounded-[20px] bg-surface" [attr.aria-label]="'common.loading' | t"></div>
      }
      @case (false) {
        <div class="flex flex-col gap-3 rounded-[20px] bg-surface px-4 py-4">
          <div class="flex items-start gap-3">
            <span class="flex size-11 shrink-0 items-center justify-center rounded-[14px] bg-[#2AABEE] text-white" aria-hidden="true">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M21.5 4.3 2.9 11.5c-1.3.5-1.3 1.2-.2 1.6l4.7 1.5 1.8 5.6c.2.6.1.9.8.9.5 0 .7-.2 1-.5l2.3-2.2 4.8 3.5c.9.5 1.5.2 1.7-.8l3.1-14.6c.3-1.3-.5-1.9-1.4-1.5zM8.9 14.3l9.6-6.1c.5-.3.9-.1.5.2l-8.2 7.4-.3 3.4z" /></svg>
            </span>
            <div class="flex min-w-0 flex-col gap-0.5">
              <span class="text-[15px] font-bold">{{ 'notify.title' | t }}</span>
              <span class="text-[13px] text-muted">{{ 'notify.pitch' | t }}</span>
            </div>
          </div>
          <button type="button" class="flex h-12 items-center justify-center gap-2 rounded-[14px] bg-[#2AABEE] text-[15px] font-extrabold text-white disabled:opacity-60"
                  [disabled]="busy()" (click)="connect()">
            @if (waiting()) {
              <span class="size-4 animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden="true"></span>
              {{ 'notify.waiting' | t }}
            } @else {
              {{ 'notify.connect' | t }}
            }
          </button>
          @if (waiting()) { <p class="text-[13px] text-muted" role="status">{{ 'notify.pressStart' | t }}</p> }
        </div>
      }
      @case (true) {
        <div class="${CARD}">
          <div class="${ROW}">
            <span class="flex size-9 shrink-0 items-center justify-center rounded-full bg-good-bg text-good-label" aria-hidden="true">✓</span>
            <span class="flex-1 text-[15px] font-semibold">{{ 'notify.connected' | t }}</span>
            <button type="button" class="h-10 rounded-full px-3 text-sm font-bold text-red-600" [disabled]="busy()" (click)="disconnect()">{{ 'notify.disconnect' | t }}</button>
          </div>
          <div class="${ROW}">
            <span class="flex min-w-0 flex-1 flex-col">
              <span id="nt-workout" class="text-[15px] font-semibold">{{ 'notify.workout' | t }}</span>
              <span class="text-[13px] text-muted">{{ 'notify.workoutHint' | t }}</span>
            </span>
            @if (s.notifyWorkout) {
              <select class="h-10 rounded-xl border border-line bg-surface-2 px-2 text-sm font-bold" [attr.aria-label]="'notify.time' | t"
                      [value]="s.notifyWorkoutHour" (change)="save({ notifyWorkoutHour: +$any($event.target).value })">
                @for (h of hours; track h) { <option [value]="h" [selected]="h === s.notifyWorkoutHour">{{ hh(h) }}</option> }
              </select>
            }
            <button type="button" role="switch" aria-labelledby="nt-workout" [attr.aria-checked]="s.notifyWorkout" (click)="save({ notifyWorkout: !s.notifyWorkout })"
                    class="relative h-8 w-[52px] shrink-0 rounded-full transition-colors" [class]="s.notifyWorkout ? 'bg-accent' : 'bg-track'">
              <span class="absolute top-1 left-1 size-6 rounded-full bg-white shadow transition-transform" [class.translate-x-5]="s.notifyWorkout"></span>
            </button>
          </div>
          <div class="${ROW}">
            <span class="flex min-w-0 flex-1 flex-col">
              <span id="nt-food" class="text-[15px] font-semibold">{{ 'notify.food' | t }}</span>
              <span class="text-[13px] text-muted">{{ 'notify.foodHint' | t }}</span>
            </span>
            @if (s.notifyFood) {
              <select class="h-10 rounded-xl border border-line bg-surface-2 px-2 text-sm font-bold" [attr.aria-label]="'notify.time' | t"
                      [value]="s.notifyFoodHour" (change)="save({ notifyFoodHour: +$any($event.target).value })">
                @for (h of hours; track h) { <option [value]="h" [selected]="h === s.notifyFoodHour">{{ hh(h) }}</option> }
              </select>
            }
            <button type="button" role="switch" aria-labelledby="nt-food" [attr.aria-checked]="s.notifyFood" (click)="save({ notifyFood: !s.notifyFood })"
                    class="relative h-8 w-[52px] shrink-0 rounded-full transition-colors" [class]="s.notifyFood ? 'bg-accent' : 'bg-track'">
              <span class="absolute top-1 left-1 size-6 rounded-full bg-white shadow transition-transform" [class.translate-x-5]="s.notifyFood"></span>
            </button>
          </div>
          <div class="${ROW}">
            <span class="flex min-w-0 flex-1 flex-col">
              <span id="nt-weekly" class="text-[15px] font-semibold">{{ 'notify.weekly' | t }}</span>
              <span class="text-[13px] text-muted">{{ 'notify.weeklyHint' | t }}</span>
            </span>
            <button type="button" role="switch" aria-labelledby="nt-weekly" [attr.aria-checked]="s.notifyWeekly" (click)="save({ notifyWeekly: !s.notifyWeekly })"
                    class="relative h-8 w-[52px] shrink-0 rounded-full transition-colors" [class]="s.notifyWeekly ? 'bg-accent' : 'bg-track'">
              <span class="absolute top-1 left-1 size-6 rounded-full bg-white shadow transition-transform" [class.translate-x-5]="s.notifyWeekly"></span>
            </button>
          </div>
          <p class="px-4 py-3 text-[13px] text-muted">{{ 'notify.botTip' | t }}</p>
        </div>
      }
    }
    @if (error(); as e) { <p role="alert" class="px-1 text-[13px] text-red-600">{{ e }}</p> }
  `,
  host: { class: 'flex flex-col gap-2' },
})
export class TelegramNotify implements OnInit {
  protected readonly profile = inject(ProfileSettings);
  private readonly repo = inject(TelegramLinkRepository);

  protected readonly hours = NOTIFY_HOURS;
  protected readonly hh = hh;
  /** null — ещё не знаем */
  protected readonly linked = signal<boolean | null>(null);
  protected readonly busy = signal(false);
  protected readonly waiting = signal(false);
  protected readonly error = signal<string | null>(null);

  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    // вернулся из Telegram — сразу проверить, не нажал ли уже Start
    const onVisible = () => {
      if (document.visibilityState === 'visible' && this.waiting()) void this.check();
    };
    document.addEventListener('visibilitychange', onVisible);
    inject(DestroyRef).onDestroy(() => {
      document.removeEventListener('visibilitychange', onVisible);
      this.stopPolling();
    });
  }

  ngOnInit(): void {
    void this.check();
  }

  protected async connect(): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    try {
      const code = await this.repo.createCode();
      openTelegramLink(`https://t.me/${environment.telegramBot}?start=${code}`);
      this.waiting.set(true);
      this.poll(POLL_TRIES);
    } catch (e) {
      this.error.set(t('common.notSaved', { error: message(e) }));
    } finally {
      this.busy.set(false);
    }
  }

  protected async disconnect(): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.repo.unlink();
      this.linked.set(false);
    } catch (e) {
      this.error.set(t('common.notSaved', { error: message(e) }));
    } finally {
      this.busy.set(false);
    }
  }

  protected async save(patch: NotifyPatch): Promise<void> {
    this.error.set(null);
    try {
      await this.profile.save(patch);
    } catch (e) {
      this.error.set(t('common.notSaved', { error: message(e) }));
    }
  }

  private async check(): Promise<void> {
    try {
      const linked = await this.repo.linked();
      this.linked.set(linked);
      if (linked) {
        this.waiting.set(false);
        this.stopPolling();
      }
    } catch {
      if (this.linked() === null) this.linked.set(false); // без сети показываем кнопку — подключение само скажет, что не так
    }
  }

  private poll(left: number): void {
    this.stopPolling();
    if (left <= 0) {
      this.waiting.set(false);
      return;
    }
    this.timer = setTimeout(async () => {
      await this.check();
      if (this.waiting()) this.poll(left - 1);
    }, POLL_MS);
  }

  private stopPolling(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }
}
