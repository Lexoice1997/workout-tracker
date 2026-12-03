// apps/web/src/features/auth-by-telegram/ui/telegram-auth.ts — вход внутри Telegram Mini App: без почты и пароля
import { ChangeDetectionStrategy, Component, inject, type OnInit, output, signal } from '@angular/core';
import { SessionStore } from '@web/entities/session';
import { TPipe } from '@web/shared/i18n';
import { telegramWebApp } from '@web/shared/lib/telegram';

/** Автовход — один раз за запуск Mini App: после «Выйти» сами снова не входим */
const AUTO_KEY = 'tg-auto-signin';

@Component({
  selector: 'app-telegram-auth',
  imports: [TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './telegram-auth.html',
})
export class TelegramAuth implements OnInit {
  private readonly session = inject(SessionStore);
  private readonly app = telegramWebApp();

  readonly signedIn = output<void>();
  readonly useEmail = output<void>();

  protected readonly name = this.app?.initDataUnsafe.user?.first_name ?? '';
  protected readonly checking = signal(true);
  protected readonly pending = signal(false);
  protected readonly error = signal<string | null>(null);

  async ngOnInit(): Promise<void> {
    if (this.app && this.firstLaunch()) {
      // привязан (в т.ч. через бота напоминаний) → сразу внутрь; нет → приветствие, аккаунт — только по кнопке
      const result = await this.session.telegram('signin', this.app.initData);
      if (result.status === 'signed-in') return this.signedIn.emit();
      if (result.status === 'error') this.error.set(result.message);
    }
    this.checking.set(false);
  }

  /** signup идемпотентен: привязанный Telegram просто входит, новый — получает аккаунт */
  protected async continue(): Promise<void> {
    if (!this.app || this.pending()) return;
    this.pending.set(true);
    this.error.set(null);
    const result = await this.session.telegram('signup', this.app.initData);
    this.pending.set(false);
    if (result.status === 'signed-in') this.signedIn.emit();
    else if (result.status === 'error') this.error.set(result.message);
  }

  private firstLaunch(): boolean {
    try {
      if (sessionStorage.getItem(AUTO_KEY) === '1') return false;
      sessionStorage.setItem(AUTO_KEY, '1');
    } catch {
      /* без sessionStorage — пробуем каждый раз */
    }
    return true;
  }
}
