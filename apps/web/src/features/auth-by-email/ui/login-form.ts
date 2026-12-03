// apps/web/src/features/auth-by-email/ui/login-form.ts — Angular 22, typed reactive forms
import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { SessionStore } from '@web/entities/session';
import { t, TPipe } from '@web/shared/i18n';
import { UiButton } from '@web/shared/ui';

export type AuthMode = 'sign-in' | 'sign-up';

@Component({
  selector: 'app-login-form',
  imports: [ReactiveFormsModule, UiButton, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './login-form.html',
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
