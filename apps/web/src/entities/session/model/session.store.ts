// apps/web/src/entities/session/model/session.store.ts — @ngrx/signals 22, Angular 22
import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withHooks, withMethods, withState } from '@ngrx/signals';
import type { Session } from '@supabase/supabase-js';
import { SUPABASE } from '@web/shared/api';

interface SessionState {
  readonly session: Session | null;
  /** loading — Supabase ещё не восстановил сессию из localStorage; guard ждёт ready */
  readonly status: 'loading' | 'ready';
}

const AUTH_ERRORS: Readonly<Record<string, string>> = {
  'Invalid login credentials': 'Неверный email или пароль',
  'Email not confirmed': 'Email не подтверждён — открой ссылку из письма',
  'User already registered': 'Такой email уже зарегистрирован — войди',
  'Password should be at least 6 characters.': 'Пароль — минимум 6 символов',
  'Signup requires a valid password': 'Введи пароль',
};

export type SignUpResult = { readonly status: 'signed-in' | 'confirm-email' } | { readonly status: 'error'; readonly message: string };

/** Единственный глобальный стор приложения */
export const SessionStore = signalStore(
  { providedIn: 'root' },
  withState<SessionState>({ session: null, status: 'loading' }),
  withComputed(({ session }) => ({
    userId: computed(() => session()?.user.id ?? null),
    email: computed(() => session()?.user.email ?? null),
    isAuthenticated: computed(() => session() !== null),
  })),
  withMethods((store, sb = inject(SUPABASE)) => ({
    /** null — успех; строка — текст ошибки для формы */
    async signIn(email: string, password: string): Promise<string | null> {
      const { data, error } = await sb.auth.signInWithPassword({ email: email.trim(), password });
      if (error) return AUTH_ERRORS[error.message] ?? error.message;
      // onAuthStateChange тоже выставит сессию — дублируем, чтобы guard после navigate видел её сразу
      patchState(store, { session: data.session, status: 'ready' });
      return null;
    },
    /** Регистрация. Если в Supabase включено подтверждение почты — сессии не будет до перехода по ссылке */
    async signUp(email: string, password: string): Promise<SignUpResult> {
      const { data, error } = await sb.auth.signUp({
        email: email.trim(),
        password,
        options: { emailRedirectTo: `${location.origin}/today` },
      });
      if (error) return { status: 'error', message: AUTH_ERRORS[error.message] ?? error.message };
      // Supabase не раскрывает, что email занят: вернёт user без identities
      if (data.user && data.user.identities?.length === 0) {
        return { status: 'error', message: AUTH_ERRORS['User already registered']! };
      }
      if (!data.session) return { status: 'confirm-email' };
      patchState(store, { session: data.session, status: 'ready' });
      return { status: 'signed-in' };
    },
    async signOut(): Promise<void> {
      await sb.auth.signOut();
      patchState(store, { session: null });
    },
  })),
  withHooks((store, sb = inject(SUPABASE)) => {
    let unsubscribe: (() => void) | undefined;
    return {
      onInit() {
        // Первым событием придёт INITIAL_SESSION: сессия из localStorage или null.
        // ВАЖНО: внутри колбэка не вызывать sb.* и не делать await — клиент держит lock.
        const { data } = sb.auth.onAuthStateChange((_event, session) => {
          patchState(store, { session, status: 'ready' });
        });
        unsubscribe = () => data.subscription.unsubscribe();
      },
      onDestroy() {
        unsubscribe?.();
      },
    };
  }),
);
