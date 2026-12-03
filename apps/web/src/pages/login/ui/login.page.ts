// apps/web/src/pages/login/ui/login.page.ts — вход: в Telegram Mini App — сам через Telegram; в браузере — почта или Telegram через бота
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { SessionStore } from '@web/entities/session';
import { LoginForm, type AuthMode } from '@web/features/auth-by-email';
import { TelegramAuth, TelegramBotLogin } from '@web/features/auth-by-telegram';
import { telegramWebApp } from '@web/shared/lib/telegram';
import { lang, LANG_NAMES, LANGS, setLanguage, t, TPipe, type Lang } from '@web/shared/i18n';

const LINK = 'font-medium text-stone-900 underline underline-offset-4';

@Component({
  selector: 'app-login-page',
  imports: [LoginForm, TelegramAuth, TelegramBotLogin, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-8 px-6 py-8">
      <header class="flex flex-col gap-2">
        <div class="flex size-14 items-center justify-center rounded-2xl bg-accent text-on-accent">
          <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
               stroke-linecap="round" aria-hidden="true"><path d="M3 10v4M6 7v10M18 7v10M21 10v4M6 12h12" /></svg>
        </div>
        <h1 class="mt-2 font-display text-[28px] font-bold">{{ 'app.name' | t }}</h1>
        <p class="text-[15px] text-stone-600">{{ subtitle() }}</p>
      </header>

      @if (linkError(); as e) {
        <!-- вошли по почте, но Telegram не привязался: вход не блокируем -->
        <section role="alert" class="flex flex-col gap-3 rounded-[20px] bg-surface p-4">
          <h2 class="text-[15px] font-bold">{{ 'auth.telegram.linkFailed' | t }}</h2>
          <p class="text-sm text-muted">{{ e }}</p>
          <button type="button" class="h-11 self-start rounded-[14px] bg-accent px-4 font-extrabold text-on-accent" (click)="goHome()">{{ 'auth.telegram.continueAnyway' | t }}</button>
        </section>
      } @else if (telegram && !emailInTelegram()) {
        <app-telegram-auth (signedIn)="goHome()" (useEmail)="emailInTelegram.set(true)" />
      } @else if (telegram) {
        <app-login-form mode="sign-in" (signedIn)="linkTelegram()" />
        @if (linking()) { <p role="status" class="text-sm text-muted">{{ 'auth.telegram.linking' | t }}</p> }
        <button type="button" class="${LINK} self-start text-[13px]" (click)="emailInTelegram.set(false)">← {{ 'auth.telegram.back' | t }}</button>
      } @else if (sentTo(); as email) {
        <section role="status" class="flex flex-col gap-3 rounded-2xl border border-stone-200 bg-white p-4">
          <h2 class="text-[15px] font-semibold">{{ 'auth.checkMail' | t }}</h2>
          <p class="text-sm text-stone-600">{{ 'auth.sentLinkBefore' | t }} <b class="text-stone-900">{{ email }}</b>. {{ 'auth.sentLinkAfter' | t }}</p>
          <button type="button" class="${LINK} self-start text-sm" (click)="switchTo('sign-in')">{{ 'auth.alreadyConfirmed' | t }}</button>
        </section>
      } @else {
        @switch (mode()) {
          @case ('sign-in') {
            <app-telegram-bot-login (signedIn)="goHome()" />
            <div class="flex items-center gap-3 text-xs font-bold uppercase tracking-[0.06em] text-muted" aria-hidden="true">
              <span class="h-px flex-1 bg-stone-200"></span>{{ 'auth.telegram.or' | t }}<span class="h-px flex-1 bg-stone-200"></span>
            </div>
            <app-login-form mode="sign-in" (signedIn)="goHome()" />
            <p class="text-[13px] text-stone-600">{{ 'auth.noAccount' | t }}
              <button type="button" class="${LINK}" (click)="switchTo('sign-up')">{{ 'auth.signUp' | t }}</button></p>
          }
          @case ('sign-up') {
            <app-login-form mode="sign-up" (signedIn)="goHome()" (confirmEmail)="sentTo.set($event)" />
            <p class="text-[13px] text-stone-600">{{ 'auth.haveAccount' | t }}
              <button type="button" class="${LINK}" (click)="switchTo('sign-in')">{{ 'auth.signIn' | t }}</button></p>
          }
        }
      }

      <!-- язык — до входа: новый человек сразу выбирает свой -->
      <div role="radiogroup" aria-label="Язык · Language · Til" class="flex flex-wrap justify-center gap-1">
        @for (l of langs; track l) {
          <button type="button" role="radio" [attr.aria-checked]="l === current" [attr.lang]="l" (click)="pickLang(l)"
                  class="h-11 rounded-full px-3.5 text-[13px] font-bold"
                  [class]="l === current ? 'bg-surface text-ink shadow-sm' : 'text-muted'">{{ langNames[l] }}</button>
        }
      </div>
    </main>
  `,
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
