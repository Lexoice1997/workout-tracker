// apps/web/src/entities/session/model/session.store.ts — @ngrx/signals 22, Angular 22
import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withHooks, withMethods, withState } from '@ngrx/signals';
import type { Session } from '@supabase/supabase-js';
import { SUPABASE } from '@web/shared/api';
import { t, type TKey } from '@web/shared/i18n';

interface SessionState {
  readonly session: Session | null;
  /** loading — Supabase ещё не восстановил сессию из localStorage; guard ждёт ready */
  readonly status: 'loading' | 'ready';
}

/** Ответы Supabase Auth → ключи словаря; незнакомое показываем как пришло */
const AUTH_ERRORS: Readonly<Record<string, TKey>> = {
  'Invalid login credentials': 'auth.errors.invalidCredentials',
  'Email not confirmed': 'auth.errors.emailNotConfirmed',
  'User already registered': 'auth.errors.alreadyRegistered',
  'Password should be at least 6 characters.': 'auth.errors.passwordShort',
  'Signup requires a valid password': 'auth.errors.passwordRequired',
  'New password should be different from the old password.': 'auth.errors.samePassword',
};

const authError = (message: string): string => {
  const key = AUTH_ERRORS[message];
  return key ? t(key) : message;
};

export type SignUpResult = { readonly status: 'signed-in' | 'confirm-email' } | { readonly status: 'error'; readonly message: string };

/** Ошибка Edge Function удаления: supabase-js кладёт сам Response в error.context. Тексты функции — русские, поэтому по статусу */
function deleteError(error: unknown): string {
  const response = (error as { context?: unknown }).context;
  if (!(response instanceof Response)) return t('auth.errors.network'); // сеть, а не ответ сервера
  return t(response.status === 401 ? 'auth.errors.sessionExpired' : 'settings.deleteFailed');
}

/** Единственный глобальный стор приложения */
export const SessionStore = signalStore(
  { providedIn: 'root' },
  withState<SessionState>({ session: null, status: 'loading' }),
  withComputed(({ session }) => ({
    userId: computed(() => session()?.user.id ?? null),
    email: computed(() => session()?.user.email ?? null),
    /** Имя из метаданных аккаунта (было у входа через Telegram); обычно null — имя задают в настройках */
    firstName: computed(() => {
      const name = session()?.user.user_metadata?.['first_name'];
      return typeof name === 'string' && name.trim() ? name.trim() : null;
    }),
    isAuthenticated: computed(() => session() !== null),
  })),
  withMethods((store, sb = inject(SUPABASE)) => ({
    /** null — успех; строка — текст ошибки для формы */
    async signIn(email: string, password: string): Promise<string | null> {
      const { data, error } = await sb.auth.signInWithPassword({ email: email.trim(), password });
      if (error) return authError(error.message);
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
      if (error) return { status: 'error', message: authError(error.message) };
      // Supabase не раскрывает, что email занят: вернёт user без identities
      if (data.user && data.user.identities?.length === 0) {
        return { status: 'error', message: t('auth.errors.alreadyRegistered') };
      }
      if (!data.session) return { status: 'confirm-email' };
      patchState(store, { session: data.session, status: 'ready' });
      return { status: 'signed-in' };
    },
    /** Смена пароля в настройках: null — успех; строка — текст ошибки */
    async updatePassword(password: string): Promise<string | null> {
      const { error } = await sb.auth.updateUser({ password });
      return error ? authError(error.message) : null;
    },
    /**
     * Удалить аккаунт со всеми данными (Edge Function delete-account; таблицы чистит ON DELETE CASCADE).
     * null — удалён и сессия стёрта; строка — текст ошибки.
     */
    async deleteAccount(): Promise<string | null> {
      const { error } = await sb.functions.invoke('delete-account', { body: { confirm: 'DELETE' } });
      if (error) return deleteError(error);
      // пользователя на сервере уже нет — выходим только локально, без запроса
      await sb.auth.signOut({ scope: 'local' });
      patchState(store, { session: null });
      return null;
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
