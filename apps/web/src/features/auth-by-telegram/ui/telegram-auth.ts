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
  template: `
    @if (checking()) {
      <p role="status" class="text-sm text-muted">{{ 'auth.telegram.checking' | t }}</p>
    } @else {
      <section class="flex flex-col gap-4">
        <div class="flex flex-col gap-1">
          <h2 class="font-display text-xl font-bold">{{ (name ? 'auth.telegram.helloName' : 'auth.telegram.hello') | t: { name } }}</h2>
          <p class="text-sm text-muted">{{ 'auth.telegram.pitch' | t }}</p>
        </div>
        @if (error(); as e) { <p role="alert" class="text-sm text-red-600">{{ e }}</p> }
        <button type="button" class="h-14 rounded-[18px] bg-accent text-base font-extrabold text-on-accent disabled:opacity-50"
                [disabled]="pending()" (click)="continue()">
          {{ (pending() ? 'auth.signingIn' : 'auth.telegram.continue') | t }}
        </button>
        <p class="text-[13px] text-muted">{{ 'auth.telegram.haveEmail' | t }}
          <button type="button" class="font-bold text-ink underline underline-offset-4" [disabled]="pending()" (click)="useEmail.emit()">
            {{ 'auth.telegram.signInEmail' | t }}</button> — {{ 'auth.telegram.willLink' | t }}</p>
      </section>
    }
  `,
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
