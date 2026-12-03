// apps/web/src/features/auth-by-telegram/ui/telegram-bot-login.ts — вход через бота в браузере и мобильном приложении.
// Кнопка → запрос входа (tg-auth start) → код на экране и ссылка на бота → «Войти» в боте → опрос забирает сессию.
// Ссылку открывает отдельный тап: window.open после await Safari блокирует, а код пользователь видит до бота.
import { ChangeDetectionStrategy, Component, DestroyRef, inject, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { SessionStore, type TelegramLoginRequest } from '@web/entities/session';
import { environment } from '@web/shared/config';
import { t, TPipe } from '@web/shared/i18n';
import { exhaustMap, from, Subscription, take, takeWhile, timer } from 'rxjs';

const POLL_MS = 2000;
/** Запрос живёт 5 минут на сервере — столько и ждём */
const POLL_TICKS = (5 * 60 * 1000) / POLL_MS;
const TG_ICON = 'M9.78 15.27l-.4 4.02c.57 0 .82-.25 1.12-.54l2.69-2.57 5.58 4.08c1.02.56 1.75.27 2.01-.94l3.64-17.08c.33-1.5-.54-2.09-1.53-1.72L1.45 8.82c-1.46.57-1.44 1.39-.25 1.76l5.46 1.7L19.33 4.3c.6-.39 1.14-.17.69.22';

@Component({
  selector: 'app-telegram-bot-login',
  imports: [TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (request(); as r) {
      <section class="flex flex-col gap-3 rounded-[20px] bg-surface p-4" role="status" aria-live="polite">
        <span class="text-xs font-extrabold uppercase tracking-[0.06em] text-muted">{{ 'auth.telegram.codeLabel' | t }}</span>
        <span class="font-display text-4xl font-bold tracking-[0.3em] tabular-nums">{{ r.code }}</span>
        <p class="text-sm text-muted">{{ 'auth.telegram.codeHint' | t }}</p>
        <!-- бренд Telegram — единственный разрешённый хардкод цвета -->
        <a [href]="botUrl(r)" target="_blank" rel="noopener"
           class="flex h-12 items-center justify-center gap-2 rounded-[16px] bg-[#2AABEE] text-base font-extrabold text-white">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path [attr.d]="icon" /></svg>
          {{ 'auth.telegram.openBot' | t }}
        </a>
        <p class="flex items-center gap-2 text-[13px] font-semibold text-muted">
          <span class="size-2 animate-pulse rounded-full bg-[#2AABEE]" aria-hidden="true"></span>{{ 'auth.telegram.waiting' | t }}
        </p>
        <button type="button" class="h-11 self-start text-sm font-bold text-muted" (click)="cancel()">{{ 'common.cancel' | t }}</button>
      </section>
    } @else {
      <button type="button" class="flex h-12 w-full items-center justify-center gap-2 rounded-[16px] bg-[#2AABEE] text-base font-extrabold text-white disabled:opacity-60"
              [disabled]="starting()" (click)="start()">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path [attr.d]="icon" /></svg>
        {{ (starting() ? 'auth.signingIn' : 'auth.telegram.signInTelegram') | t }}
      </button>
    }
    @if (error(); as e) { <p role="alert" class="text-sm text-red-600">{{ e }}</p> }
  `,
})
export class TelegramBotLogin {
  private readonly session = inject(SessionStore);
  private readonly destroyRef = inject(DestroyRef);

  readonly signedIn = output<void>();

  protected readonly icon = TG_ICON;
  protected readonly request = signal<TelegramLoginRequest | null>(null);
  protected readonly starting = signal(false);
  protected readonly error = signal<string | null>(null);
  private polling: Subscription | null = null;

  protected botUrl(r: TelegramLoginRequest): string {
    return `https://t.me/${environment.telegramBot}?start=login_${r.id.replace(/-/g, '')}`;
  }

  protected async start(): Promise<void> {
    if (this.starting()) return;
    this.starting.set(true);
    this.error.set(null);
    const r = await this.session.telegramLoginStart();
    this.starting.set(false);
    if (typeof r === 'string') return this.error.set(r);
    this.request.set(r);
    this.poll(r);
  }

  protected cancel(): void {
    this.polling?.unsubscribe();
    this.request.set(null);
  }

  private poll(r: TelegramLoginRequest): void {
    this.polling?.unsubscribe();
    this.polling = timer(POLL_MS, POLL_MS)
      .pipe(
        take(POLL_TICKS),
        // exhaustMap: медленный ответ — следующий тик пропускаем, а не шлём запросы стопкой
        exhaustMap(() => from(this.session.telegramLoginPoll(r))),
        takeWhile((res) => res.status === 'pending', true),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (res) => {
          if (res.status === 'signed-in') this.signedIn.emit();
          else if (res.status === 'expired') this.expire();
          else if (res.status === 'error') {
            this.request.set(null);
            this.error.set(res.message);
          }
        },
        complete: () => {
          if (this.request() === r) this.expire(); // 5 минут прошли, а подтверждения нет
        },
      });
  }

  /** Не подтвердил за 5 минут — запрос сгорел, предлагаем начать заново */
  private expire(): void {
    this.request.set(null);
    this.error.set(t('auth.telegram.expired'));
  }
}
