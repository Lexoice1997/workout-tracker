// supabase/functions/tg-auth/index.ts — Supabase Edge Function (Deno 2): вход через Telegram.
// Секрет: TELEGRAM_BOT_TOKEN. verify_jwt выключен — проверяем сами (подпись initData, секрет опроса, Bearer).
//
// Mini App (внутри Telegram), POST { action, initData }:
//   signin — Telegram привязан → { status: 'ok', session }; нет → { status: 'not_linked' }
//   signup — привязан → вход; нет → новый аккаунт → { status: 'ok', session }
//   link   — привязать Telegram к аккаунту из Authorization: Bearer <jwt> → { status: 'ok' }
// Браузер и мобильное приложение — через бота:
//   start  — {} → { id, poll, code }: ссылка t.me/<bot>?start=login_<id без дефисов>, код сверить в боте
//   poll   — { id, poll } → { status: 'pending' | 'expired' } или { status: 'ok', session } (один раз)
// Ошибка: { error, code }, code ∈ bad_request | bad_init_data | unauthorized | taken | has_other | server
import { createClient } from 'npm:@supabase/supabase-js@2.119.0';
import { createTelegramUser, linkedUser, linkTelegram, sessionFor, sha256 } from '../_shared/telegram-account.ts';
import { validateInitData } from './init-data.ts';
import { serve } from '../_shared/sentry.ts';

const CORS = {
  'Access-Control-Allow-Origin': '*', // авторизация — подписью, секретом опроса и Bearer, не куками
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const fail = (status: number, code: string, error: string) => json(status, { error, code });

const env = (name: string) => Deno.env.get(name) ?? '';
const hex = (bytes: Uint8Array) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');

serve('tg-auth', async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  if (req.method !== 'POST') return fail(405, 'bad_request', 'Только POST');

  const botToken = env('TELEGRAM_BOT_TOKEN');
  const url = env('SUPABASE_URL');
  const serviceKey = env('SUPABASE_SERVICE_ROLE_KEY');
  const anonKey = env('SUPABASE_ANON_KEY');
  if (!botToken || !url || !serviceKey || !anonKey) return fail(500, 'server', 'Функция не настроена');

  let body: { action?: unknown; initData?: unknown; id?: unknown; poll?: unknown };
  try {
    body = await req.json();
  } catch {
    return fail(400, 'bad_request', 'Тело — JSON');
  }

  const noSession = { auth: { persistSession: false, autoRefreshToken: false } };
  const admin = createClient(url, serviceKey, noSession);
  const anon = createClient(url, anonKey, noSession);

  try {
    // ---- вход через бота
    if (body.action === 'start') {
      const poll = hex(crypto.getRandomValues(new Uint8Array(32)));
      const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 10000).padStart(4, '0');
      // заодно чистим протухшие запросы — таблица не растёт
      await admin.from('telegram_login_requests').delete().lt('expires_at', new Date(Date.now() - 3600_000).toISOString());
      const { data, error } = await admin
        .from('telegram_login_requests')
        .insert({ poll_hash: await sha256(poll), code })
        .select('id')
        .single();
      if (error) throw new Error(error.message);
      return json(200, { id: data.id, poll, code });
    }

    if (body.action === 'poll') {
      if (typeof body.id !== 'string' || typeof body.poll !== 'string') return fail(400, 'bad_request', 'Нет id или poll');
      const { data: r } = await admin
        .from('telegram_login_requests')
        .select('status, user_id, poll_hash, expires_at')
        .eq('id', body.id)
        .maybeSingle();
      if (!r || r.poll_hash !== (await sha256(body.poll))) return fail(401, 'unauthorized', 'Неизвестный запрос входа');
      if (r.status === 'used' || (r.status === 'pending' && r.expires_at < new Date().toISOString())) return json(200, { status: 'expired' });
      if (r.status === 'pending' || !r.user_id) return json(200, { status: 'pending' });
      // approved → used атомарно: сессию получает только один опрос
      const { data: won } = await admin
        .from('telegram_login_requests')
        .update({ status: 'used' })
        .eq('id', body.id)
        .eq('status', 'approved')
        .select('user_id')
        .maybeSingle();
      if (!won?.user_id) return json(200, { status: 'expired' });
      return json(200, { status: 'ok', session: await sessionFor(admin, anon, won.user_id) });
    }

    // ---- Mini App: подпись initData
    const { action, initData } = body;
    if (action !== 'signin' && action !== 'signup' && action !== 'link') return fail(400, 'bad_request', 'Неизвестное действие');
    if (typeof initData !== 'string') return fail(400, 'bad_request', 'Нет initData');
    const checked = await validateInitData(initData, botToken);
    if (!checked.ok) return fail(401, 'bad_init_data', checked.reason);
    const tg = checked.user;

    if (action === 'link') {
      const jwt = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') ?? '';
      const { data: auth, error } = await admin.auth.getUser(jwt);
      if (error || !auth.user) return fail(401, 'unauthorized', 'Нужен вход');
      const res = await linkTelegram(admin, tg, auth.user.id);
      if (res === 'taken') return fail(409, 'taken', 'Этот Telegram уже привязан к другому аккаунту');
      if (res === 'has-other') return fail(409, 'has_other', 'К аккаунту уже привязан другой Telegram');
      return json(200, { status: 'ok' });
    }

    const existing = await linkedUser(admin, tg);
    if (action === 'signin' && !existing) return json(200, { status: 'not_linked' });
    const userId = existing ?? (await createTelegramUser(admin, tg));
    return json(200, { status: 'ok', session: await sessionFor(admin, anon, userId) });
  } catch (e) {
    console.error('tg-auth', e);
    return fail(500, 'server', e instanceof Error ? e.message : String(e));
  }
});
