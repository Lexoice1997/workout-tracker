// apps/web/src/pages/login/ui/login.page.ts — вход: в Telegram Mini App — сам через Telegram; в браузере — почта или Telegram через бота
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { SessionStore } from '@web/entities/session';
import { LoginForm, type AuthMode } from '@web/features/auth-by-email';
import { TelegramAuth, TelegramBotLogin } from '@web/features/auth-by-telegram';
import { telegramWebApp } from '@web/shared/lib/telegram';
import { lang, LANG_NAMES, LANGS, setLanguage, t, TPipe, type Lang } from '@web/shared/i18n';

@Component({
  selector: 'app-login-page',
  imports: [LoginForm, TelegramAuth, TelegramBotLogin, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './login.page.html',
})
export class LoginPage {
  private readonly router = inject(Router);
  private readonly session = inject(SessionStore);

  /** Внутри Telegram Mini App — вход через Telegram, почта — только чтобы привязать старый аккаунт */
  protected readonly telegram = telegramWebApp();
  protected readonly emailInTelegram = signal(false);
  protected readonly linking = signal(false);
  protected readonly linkError = signal<string | null>(null);

  protected readonly mode = signal<AuthMode>('sign-in');
  protected readonly sentTo = signal<string | null>(null);

  protected readonly subtitle = computed(() => {
    if (this.telegram) return t(this.emailInTelegram() ? 'auth.telegram.subtitleLink' : 'auth.telegram.subtitle');
    return t(this.mode() === 'sign-up' ? 'auth.subtitleSignUp' : 'auth.subtitleSignIn');
  });

  protected readonly langs = LANGS;
  protected readonly langNames = LANG_NAMES;
  protected readonly current = lang;

  protected pickLang(next: Lang): void {
    setLanguage(next);
  }

  protected switchTo(mode: AuthMode): void {
    this.sentTo.set(null);
    this.mode.set(mode);
  }

  /** Вошли по почте внутри Telegram → привязываем этот Telegram к аккаунту */
  protected async linkTelegram(): Promise<void> {
    if (!this.telegram) return this.goHome();
    this.linking.set(true);
    const result = await this.session.telegram('link', this.telegram.initData);
    this.linking.set(false);
    if (result.status === 'error') this.linkError.set(result.message);
    else this.goHome();
  }

  protected goHome(): void {
    void this.router.navigateByUrl('/today', { replaceUrl: true }); // «назад» не вернёт на логин
  }
}
