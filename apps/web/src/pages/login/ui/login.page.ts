// apps/web/src/pages/login/ui/login.page.ts — вход и регистрация
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { LoginForm, type AuthMode } from '@web/features/auth-by-email';

const LINK = 'font-medium text-stone-900 underline underline-offset-4';

@Component({
  selector: 'app-login-page',
  imports: [LoginForm],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-8 px-6 py-8">
      <header class="flex flex-col gap-2">
        <div class="flex size-14 items-center justify-center rounded-2xl bg-stone-900">
          <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2"
               stroke-linecap="round" aria-hidden="true"><path d="M3 10v4M6 7v10M18 7v10M21 10v4M6 12h12" /></svg>
        </div>
        <h1 class="mt-2 text-[28px] font-bold">Дневник тренировок</h1>
        <p class="text-[15px] text-stone-600">{{ mode() === 'sign-up' ? 'Новый аккаунт' : 'Вход по email и паролю' }}</p>
      </header>

      @if (sentTo(); as email) {
        <section role="status" class="flex flex-col gap-3 rounded-2xl border border-stone-200 bg-white p-4">
          <h2 class="text-[15px] font-semibold">Проверь почту</h2>
          <p class="text-sm text-stone-600">Отправили ссылку на <b class="text-stone-900">{{ email }}</b>. Открой её — и попадёшь в приложение. Письма нет — загляни в «Спам».</p>
          <button type="button" class="${LINK} self-start text-sm" (click)="switchTo('sign-in')">Уже подтвердил — войти</button>
        </section>
      } @else {
        @switch (mode()) {
          @case ('sign-in') {
            <app-login-form mode="sign-in" (signedIn)="goHome()" />
            <p class="text-[13px] text-stone-600">Нет аккаунта?
              <button type="button" class="${LINK}" (click)="switchTo('sign-up')">Зарегистрироваться</button></p>
          }
          @case ('sign-up') {
            <app-login-form mode="sign-up" (signedIn)="goHome()" (confirmEmail)="sentTo.set($event)" />
            <p class="text-[13px] text-stone-600">Уже есть аккаунт?
              <button type="button" class="${LINK}" (click)="switchTo('sign-in')">Войти</button></p>
          }
        }
      }
    </main>
  `,
})
export class LoginPage {
  private readonly router = inject(Router);

  protected readonly mode = signal<AuthMode>('sign-in');
  protected readonly sentTo = signal<string | null>(null);

  protected switchTo(mode: AuthMode): void {
    this.sentTo.set(null);
    this.mode.set(mode);
  }

  protected goHome(): void {
    void this.router.navigateByUrl('/today', { replaceUrl: true }); // «назад» не вернёт на логин
  }
}
