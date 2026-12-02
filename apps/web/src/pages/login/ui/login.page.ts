// apps/web/src/pages/login/ui/login.page.ts — вход и регистрация по почте и паролю (и в браузере, и в Telegram), выбор языка
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { LoginForm, type AuthMode } from '@web/features/auth-by-email';
import { lang, LANG_NAMES, LANGS, setLanguage, t, TPipe, type Lang } from '@web/shared/i18n';

const LINK = 'font-medium text-stone-900 underline underline-offset-4';

@Component({
  selector: 'app-login-page',
  imports: [LoginForm, TPipe],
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

      @if (sentTo(); as email) {
        <section role="status" class="flex flex-col gap-3 rounded-2xl border border-stone-200 bg-white p-4">
          <h2 class="text-[15px] font-semibold">{{ 'auth.checkMail' | t }}</h2>
          <p class="text-sm text-stone-600">{{ 'auth.sentLinkBefore' | t }} <b class="text-stone-900">{{ email }}</b>. {{ 'auth.sentLinkAfter' | t }}</p>
          <button type="button" class="${LINK} self-start text-sm" (click)="switchTo('sign-in')">{{ 'auth.alreadyConfirmed' | t }}</button>
        </section>
      } @else {
        @switch (mode()) {
          @case ('sign-in') {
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

  protected readonly mode = signal<AuthMode>('sign-in');
  protected readonly sentTo = signal<string | null>(null);

  protected readonly subtitle = computed(() => t(this.mode() === 'sign-up' ? 'auth.subtitleSignUp' : 'auth.subtitleSignIn'));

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

  protected goHome(): void {
    void this.router.navigateByUrl('/today', { replaceUrl: true }); // «назад» не вернёт на логин
  }
}
