// apps/web/src/pages/settings/ui/telegram-notify.ts — «Напоминания в Telegram» в настройках.
// Подключить: код от сервера → t.me/<бот>?start=<код> → бот запоминает чат; пока ждём — опрашиваем статус.
// Подключено: что присылать (зал / еда) и во сколько; «Отключить».
import { ChangeDetectionStrategy, Component, DestroyRef, inject, type OnInit, signal } from '@angular/core';
import { NOTIFY_HOURS, ProfileSettings, TelegramLinkRepository, type UserSettings } from '@web/entities/profile';
import { environment } from '@web/shared/config';
import { TPipe, t } from '@web/shared/i18n';
import { openTelegramLink } from '@web/shared/lib/telegram';

const POLL_MS = 3000;
const POLL_TRIES = 60; // ~3 минуты: дольше код всё равно мало кто держит открытым

type NotifyPatch = Partial<Pick<UserSettings, 'notifyWorkout' | 'notifyFood' | 'notifyWorkoutHour' | 'notifyFoodHour' | 'notifyWeekly'>>;

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
const hh = (h: number) => `${String(h).padStart(2, '0')}:00`;

@Component({
  selector: 'app-telegram-notify',
  imports: [TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './telegram-notify.html',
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
