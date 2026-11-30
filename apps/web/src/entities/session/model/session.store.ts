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

/** signed-in — вошли; not-linked — этот Telegram ещё ни к чему не привязан (только для signin) */
export type TelegramAuthResult =
  | { readonly status: 'signed-in' | 'not-linked' | 'linked' }
  | { readonly status: 'error'; readonly message: string };

interface TgAuthResponse {
  readonly status?: 'ok' | 'not_linked';
  readonly session?: { readonly access_token: string; readonly refresh_token: string };
  readonly error?: string;
}

/** Текст ошибки из ответа функции: supabase-js кладёт сам Response в error.context */
async function functionError(error: unknown): Promise<string> {
  const response = (error as { context?: unknown }).context;
  if (response instanceof Response) {
    try {
      const body = (await response.json()) as TgAuthResponse;
      if (body.error) return body.error;
    } catch {
      /* не JSON — ниже общий текст */
    }
  }
  return error instanceof Error ? error.message : 'Не удалось связаться с сервером';
}

/** Единственный глобальный стор приложения */
export const SessionStore = signalStore(
  { providedIn: 'root' },
  withState<SessionState>({ session: null, status: 'loading' }),
  withComputed(({ session }) => ({
    userId: computed(() => session()?.user.id ?? null),
    email: computed(() => session()?.user.email ?? null),
    /** Имя из Telegram (метаданные при входе через Mini App); у email-аккаунтов — null */
    firstName: computed(() => {
      const name = session()?.user.user_metadata?.['first_name'];
      return typeof name === 'string' && name.trim() ? name.trim() : null;
    }),
    isAuthenticated: computed(() => session() !== null),
  })),
  withMethods((store, sb = inject(SUPABASE)) => ({
    /**
     * Вход из Telegram Mini App по подписанной initData.
     * signin — только если Telegram уже привязан; signup — создать аккаунт; link — привязать к текущему аккаунту.
     */
    async telegram(action: 'signin' | 'signup' | 'link', initData: string): Promise<TelegramAuthResult> {
      const { data, error } = await sb.functions.invoke<TgAuthResponse>('tg-auth', { body: { action, initData } });
      if (error) return { status: 'error', message: await functionError(error) };
      if (data?.status === 'not_linked') return { status: 'not-linked' };
      if (action === 'link') return { status: 'linked' };
      if (!data?.session) return { status: 'error', message: 'Сервер не вернул сессию' };
      const { data: set, error: setError } = await sb.auth.setSession(data.session);
      if (setError || !set.session) return { status: 'error', message: setError?.message ?? 'Не удалось сохранить сессию' };
      patchState(store, { session: set.session, status: 'ready' });
      return { status: 'signed-in' };
    },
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
