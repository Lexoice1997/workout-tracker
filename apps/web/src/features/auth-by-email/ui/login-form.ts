// apps/web/src/features/auth-by-email/ui/login-form.ts — Angular 22, typed reactive forms
import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { SessionStore } from '@web/entities/session';
import { t, TPipe } from '@web/shared/i18n';
import { UiButton } from '@web/shared/ui';

const INPUT =
  'h-12 w-full rounded-xl border border-stone-300 bg-white px-3.5 text-base text-stone-900 ' +
  'outline-none focus:border-accent focus:ring-2 focus:ring-accent/30';

export type AuthMode = 'sign-in' | 'sign-up';

@Component({
  selector: 'app-login-form',
  imports: [ReactiveFormsModule, UiButton, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form [formGroup]="form" (ngSubmit)="submit()" class="flex flex-col gap-5" novalidate>
      <div class="flex flex-col gap-2">
        <label for="email" class="text-sm font-medium">{{ 'auth.email' | t }}</label>
        <input id="email" type="email" formControlName="email" autocomplete="email"
               inputmode="email" autocapitalize="none" class="${INPUT}" />
      </div>

      <div class="flex flex-col gap-2">
        <label for="password" class="text-sm font-medium">{{ 'auth.password' | t }}</label>
        <div class="relative">
          <input id="password" formControlName="password"
                 [attr.autocomplete]="mode() === 'sign-up' ? 'new-password' : 'current-password'"
                 [type]="showPassword() ? 'text' : 'password'" class="${INPUT} pr-12" />
          <button type="button" class="absolute top-0.5 right-0.5 flex size-11 items-center justify-center text-stone-600"
                  [attr.aria-label]="(showPassword() ? 'auth.hidePassword' : 'auth.showPassword') | t"
                  [attr.aria-pressed]="showPassword()" (click)="showPassword.update((v) => !v)">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
                 stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" />
            </svg>
          </button>
        </div>
        @if (mode() === 'sign-up') {
          <p class="text-[13px] text-stone-600">{{ 'auth.passwordHint' | t }}</p>
        }
        @if (error(); as message) {
          <p role="alert" class="text-sm text-red-700">{{ message }}</p>
        }
      </div>

      <button uiButton type="submit" [disabled]="pending()">
        @if (mode() === 'sign-up') { {{ (pending() ? 'auth.signingUp' : 'auth.signUp') | t }} }
        @else { {{ (pending() ? 'auth.signingIn' : 'auth.signIn') | t }} }
      </button>
    </form>
  `,
})
export class LoginForm {
  private readonly session = inject(SessionStore);

  readonly mode = input<AuthMode>('sign-in');
  /** Страница решает, куда вести после входа: фича не знает про роуты */
  readonly signedIn = output<void>();
  /** Регистрация прошла, но Supabase ждёт подтверждения почты */
  readonly confirmEmail = output<string>();

  protected readonly form = inject(NonNullableFormBuilder).group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required]],
  });
  protected readonly pending = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly showPassword = signal(false);

  protected async submit(): Promise<void> {
    if (this.form.invalid) {
      this.error.set(t('auth.enterEmailPassword'));
      return;
    }
    const { email, password } = this.form.getRawValue();
    const signUp = this.mode() === 'sign-up';
    if (signUp && password.length < 8) {
      this.error.set(t('auth.passwordMin'));
      return;
    }
    if (this.pending()) return; // защита от двойного тапа
    this.pending.set(true);
    this.error.set(null);

    if (signUp) {
      const result = await this.session.signUp(email, password);
      this.pending.set(false);
      if (result.status === 'error') this.error.set(result.message);
      else if (result.status === 'confirm-email') this.confirmEmail.emit(email.trim());
      else this.signedIn.emit();
      return;
    }

    const message = await this.session.signIn(email, password);
    this.pending.set(false);
    if (message) this.error.set(message);
    else this.signedIn.emit();
  }
}
