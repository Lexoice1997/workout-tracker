// apps/web/src/shared/api/supabase.client.ts — клиент Supabase из отдельных пакетов: auth, REST (PostgREST), Edge Functions.
// Почему не createClient: он всегда тянет Realtime, Storage и Iceberg (~100 kB в стартовом бандле), а мы их не используем.
// Поведение — как у supabase-js 2.118: тот же ключ сессии в localStorage, те же заголовки apikey / Authorization.
// Понадобится Realtime или Storage — вернуть createClient (тип Supabase останется совместим по используемым полям).
import { InjectionToken, makeEnvironmentProviders, type EnvironmentProviders } from '@angular/core';
import { GoTrueClient } from '@supabase/auth-js'; // = AuthClient (тот экспортирован только значением)
import { FunctionsClient } from '@supabase/functions-js';
import { PostgrestClient } from '@supabase/postgrest-js';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@tracker/db-types';
import { environment } from '@web/shared/config/environment';

type Full = SupabaseClient<Database>;

/** То, чем пользуется приложение: вход, таблицы и RPC (типизированы по Database), Edge Functions */
export interface Supabase {
  readonly auth: GoTrueClient;
  readonly from: Full['from'];
  readonly rpc: Full['rpc'];
  readonly functions: FunctionsClient;
}

export const SUPABASE = new InjectionToken<Supabase>('SUPABASE');

// новые ключи (sb_publishable_…) — не JWT: в Edge Functions без сессии их не шлём как Bearer (так делает и supabase-js)
const isNewApiKey = (key: string) => key.startsWith('sb_publishable_') || key.startsWith('sb_secret_');

export function createSupabase(url: string, key: string): Supabase {
  const base = new URL(url);
  const auth = new GoTrueClient({
    url: new URL('auth/v1', base).href,
    headers: { Authorization: `Bearer ${key}`, apikey: key },
    storageKey: `sb-${base.hostname.split('.')[0]}-auth-token`, // как в supabase-js: старые сессии остаются валидны
    autoRefreshToken: true,
    persistSession: true, // сессия в localStorage, рефреш сам
    detectSessionInUrl: true,
    flowType: 'implicit',
  });

  /** fetch с токеном сессии: без сессии — ключ проекта (для REST) или ничего (для функций с новым ключом) */
  const withAuth = (keyAsBearer: boolean): typeof fetch => async (input, init) => {
    const { data } = await auth.getSession();
    const headers = new Headers(init?.headers);
    if (!headers.has('apikey')) headers.set('apikey', key);
    const bearer = data.session?.access_token ?? (keyAsBearer ? key : null);
    if (!headers.has('Authorization') && bearer) headers.set('Authorization', `Bearer ${bearer}`);
    return fetch(input, { ...init, headers });
  };

  // generic-параметры PostgrestClient у supabase-js свои (версия PostgREST из Database) — берём его тип целиком
  const rest = new PostgrestClient(new URL('rest/v1', base).href, { fetch: withAuth(true) }) as unknown as Full['rest'];
  return {
    auth,
    from: rest.from.bind(rest) as Full['from'],
    rpc: rest.rpc.bind(rest) as Full['rpc'],
    functions: new FunctionsClient(new URL('functions/v1', base).href, { customFetch: withAuth(!isNewApiKey(key)) }),
  };
}

/** Один клиент на приложение; подключается в app.config.ts */
export const provideSupabase = (): EnvironmentProviders =>
  makeEnvironmentProviders([{ provide: SUPABASE, useFactory: () => createSupabase(environment.supabaseUrl, environment.supabaseKey) }]);
