// apps/web/src/features/auth-by-telegram/ui/telegram-auth.ts — вход из Telegram Mini App без email и пароля
import { ChangeDetectionStrategy, Component, inject, type OnInit, output, signal } from '@angular/core';
import { SessionStore } from '@web/entities/session';
import { telegramWebApp } from '@web/shared/lib/telegram';
import { UiButton } from '@web/shared/ui';

/** Автовход — один раз за запуск Mini App: после «Выйти» сами снова не входим */
const AUTO_KEY = 'tg-auto-signin';

@Component({
  selector: 'app-telegram-auth',
  imports: [UiButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (checking()) {
      <p role="status" class="text-sm text-stone-600">Входим через Telegram…</p>
    } @else {
      <section class="flex flex-col gap-4">
        <div class="flex flex-col gap-1">
          <h2 class="text-lg font-semibold">Привет{{ name ? ', ' + name : '' }}!</h2>
          <p class="text-sm text-stone-600">Готовые программы, подходы и веса, прогресс по каждому упражнению — всё в одном месте.</p>
        </div>
        @if (error(); as e) { <p role="alert" class="text-sm text-red-700">{{ e }}</p> }
        <button uiButton type="button" [disabled]="pending()" (click)="continue()">
          {{ pending() ? 'Входим…' : 'Продолжить через Telegram' }}
        </button>
        <p class="text-[13px] text-stone-600">Уже пользуешься приложением на сайте?
          <button type="button" class="font-medium text-stone-900 underline underline-offset-4" [disabled]="pending()"
                  (click)="useEmail.emit()">Войти по email</button> — и Telegram привяжется к этому аккаунту.</p>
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
    if (this.firstLaunch() && this.app) {
      // Telegram уже привязан → сразу внутрь; нет → показываем приветствие, аккаунт создаём только по кнопке
      const result = await this.session.telegram('signin', this.app.initData);
      if (result.status === 'signed-in') {
        this.signedIn.emit();
        return;
      }
      if (result.status === 'error') this.error.set(result.message);
    }
    this.checking.set(false);
  }

  /** signup на сервере идемпотентен: привязанный Telegram просто входит, новый — получает аккаунт */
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
