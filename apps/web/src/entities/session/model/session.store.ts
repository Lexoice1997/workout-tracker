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

/** Mini App: вошли / Telegram не привязан / привязали к текущему аккаунту / ошибка */
export type TelegramAuthResult =
  | { readonly status: 'signed-in' | 'not-linked' | 'linked' }
  | { readonly status: 'error'; readonly message: string };
/** Запрос входа через бота: id — в ссылку на бота, code — сверить глазами, poll — секрет опроса */
export interface TelegramLoginRequest {
  readonly id: string;
  readonly poll: string;
  readonly code: string;
}
export type TelegramPollResult = { readonly status: 'pending' | 'expired' | 'signed-in' } | { readonly status: 'error'; readonly message: string };

interface TgAuthResponse {
  readonly status?: 'ok' | 'not_linked' | 'pending' | 'expired';
  readonly session?: { readonly access_token: string; readonly refresh_token: string };
  readonly id?: string;
  readonly poll?: string;
  readonly code?: string;
}

/** Ошибка tg-auth: ветвимся по code из JSON, текст — из словаря */
async function tgAuthError(error: unknown): Promise<string> {
  const response = (error as { context?: unknown }).context;
  if (!(response instanceof Response)) return t('auth.errors.network');
  const body = (await response.json().catch(() => null)) as { code?: string } | null;
  switch (body?.code) {
    case 'taken': return t('auth.telegram.errors.taken');
    case 'has_other': return t('auth.telegram.errors.hasOther');
    case 'bad_init_data': return t('auth.telegram.errors.badInitData');
    case 'unauthorized': return t('auth.errors.sessionExpired');
    default: return t('auth.telegram.errors.server');
  }
}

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
  withMethods((store, sb = inject(SUPABASE)) => {
    /** Токены от tg-auth → сессия supabase-js (сохранится и будет обновляться сама) */
    async function adopt(tokens: TgAuthResponse['session']): Promise<string | null> {
      if (!tokens) return t('auth.telegram.errors.server');
      const { data, error } = await sb.auth.setSession(tokens);
      if (error || !data.session) return error?.message ?? t('auth.telegram.errors.server');
      patchState(store, { session: data.session, status: 'ready' });
      return null;
    }

    return {
    /** Mini App: подпись initData. link — привязать Telegram к аккаунту, в который вошли по почте */
    async telegram(action: 'signin' | 'signup' | 'link', initData: string): Promise<TelegramAuthResult> {
      const { data, error } = await sb.functions.invoke<TgAuthResponse>('tg-auth', { body: { action, initData } });
      if (error) return { status: 'error', message: await tgAuthError(error) };
      if (data?.status === 'not_linked') return { status: 'not-linked' };
      if (action === 'link') return { status: 'linked' };
      const failed = await adopt(data?.session);
      return failed ? { status: 'error', message: failed } : { status: 'signed-in' };
    },
    /** Браузер и приложение: начать вход через бота */
    async telegramLoginStart(): Promise<TelegramLoginRequest | string> {
      const { data, error } = await sb.functions.invoke<TgAuthResponse>('tg-auth', { body: { action: 'start' } });
      if (error) return tgAuthError(error);
      if (!data?.id || !data.poll || !data.code) return t('auth.telegram.errors.server');
      return { id: data.id, poll: data.poll, code: data.code };
    },
    /** Опрос: подтвердил ли пользователь вход в боте */
    async telegramLoginPoll(req: TelegramLoginRequest): Promise<TelegramPollResult> {
      const { data, error } = await sb.functions.invoke<TgAuthResponse>('tg-auth', { body: { action: 'poll', id: req.id, poll: req.poll } });
      if (error) return { status: 'error', message: await tgAuthError(error) };
      if (data?.status === 'pending' || data?.status === 'expired') return { status: data.status };
      const failed = await adopt(data?.session);
      return failed ? { status: 'error', message: failed } : { status: 'signed-in' };
    },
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
    };
  }),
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
