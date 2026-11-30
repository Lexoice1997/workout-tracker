// supabase/functions/tg-auth/index.ts — Supabase Edge Function (Deno 2)
// Вход из Telegram Mini App: initData (подписана токеном бота) → сессия Supabase.
// Секрет: TELEGRAM_BOT_TOKEN (Dashboard → Edge Functions → Secrets). verify_jwt выключен — проверяем сами.
//
// POST { action: 'signin' | 'signup' | 'link', initData }
//   signin — Telegram уже привязан → { status: 'ok', session }; нет → { status: 'not_linked' }
//   signup — новый аккаунт для этого Telegram (или вход, если уже привязан) → { status: 'ok', session }
//   link   — привязать Telegram к аккаунту из Authorization: Bearer <jwt> → { status: 'ok' }
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2.119.0';
import { validateInitData, type TelegramUser } from './init-data.ts';

const CORS = {
  'Access-Control-Allow-Origin': '*', // авторизация — подписью initData и Bearer-токеном, не куками
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

const REASONS: Readonly<Record<string, string>> = {
  malformed: 'Некорректные данные Telegram',
  'bad-signature': 'Подпись Telegram не сошлась',
  expired: 'Данные Telegram устарели — открой приложение заново',
  'no-user': 'Telegram не передал пользователя',
};

const env = (name: string) => Deno.env.get(name) ?? '';

/** Одноразовая сессия для пользователя: magic link без письма → обмен token_hash на токены */
async function sessionFor(admin: SupabaseClient, anon: SupabaseClient, email: string) {
  const { data: link, error } = await admin.auth.admin.generateLink({ type: 'magiclink', email });
  if (error) throw new Error(`generateLink: ${error.message}`);
  const { data, error: otpError } = await anon.auth.verifyOtp({ type: 'magiclink', token_hash: link.properties.hashed_token });
  if (otpError || !data.session) throw new Error(`verifyOtp: ${otpError?.message ?? 'нет сессии'}`);
  return { access_token: data.session.access_token, refresh_token: data.session.refresh_token };
}

async function emailOf(admin: SupabaseClient, userId: string): Promise<string> {
  const { data, error } = await admin.auth.admin.getUserById(userId);
  if (error || !data.user?.email) throw new Error('У аккаунта нет email — вход невозможен');
  return data.user.email;
}

async function linkedUser(admin: SupabaseClient, telegramId: number): Promise<string | null> {
  const { data, error } = await admin.from('telegram_accounts').select('user_id').eq('telegram_id', telegramId).maybeSingle();
  if (error) throw new Error(error.message);
  return data?.user_id ?? null;
}

const accountRow = (u: TelegramUser, userId: string) => ({
  telegram_id: u.id,
  user_id: userId,
  username: u.username ?? null,
  first_name: u.first_name ?? null,
});

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  if (req.method !== 'POST') return json(405, { error: 'Только POST' });

  const botToken = env('TELEGRAM_BOT_TOKEN');
  const url = env('SUPABASE_URL');
  const serviceKey = env('SUPABASE_SERVICE_ROLE_KEY');
  const anonKey = env('SUPABASE_ANON_KEY');
  if (!botToken) return json(500, { error: 'Не задан секрет TELEGRAM_BOT_TOKEN' });
  if (!url || !serviceKey || !anonKey) return json(500, { error: 'Нет ключей Supabase в окружении функции' });

  let body: { action?: unknown; initData?: unknown };
  try {
    body = await req.json();
  } catch {
    return json(400, { error: 'Тело — JSON' });
  }
  const { action, initData } = body;
  if (action !== 'signin' && action !== 'signup' && action !== 'link') return json(400, { error: 'Неизвестное действие' });
  if (typeof initData !== 'string') return json(400, { error: 'Нет initData' });

  const checked = await validateInitData(initData, botToken);
  if (!checked.ok) return json(401, { error: REASONS[checked.reason] });
  const tg = checked.user;

  const noSession = { auth: { persistSession: false, autoRefreshToken: false } };
  const admin = createClient(url, serviceKey, noSession);
  const anon = createClient(url, anonKey, noSession);

  try {
    const existing = await linkedUser(admin, tg.id);

    if (action === 'signin') {
      if (!existing) return json(200, { status: 'not_linked' });
      return json(200, { status: 'ok', session: await sessionFor(admin, anon, await emailOf(admin, existing)) });
    }

    if (action === 'signup') {
      if (existing) return json(200, { status: 'ok', session: await sessionFor(admin, anon, await emailOf(admin, existing)) });
      // Email технический: писем на него не шлём. Случайная часть — чтобы адрес нельзя было угадать
      // и заранее зарегистрировать через обычную форму. Вход ищем только по telegram_accounts, не по email.
      const email = `tg${tg.id}.${crypto.randomUUID().slice(0, 8)}@telegram.local`;
      const { data: created, error } = await admin.auth.admin.createUser({
        email,
        email_confirm: true,
        user_metadata: { telegram_id: tg.id, first_name: tg.first_name, username: tg.username },
      });
      if (error || !created.user) throw new Error(`createUser: ${error?.message ?? 'нет пользователя'}`);
      const userId = created.user.id;

      const { error: linkError } = await admin.from('telegram_accounts').insert(accountRow(tg, userId));
      if (linkError) {
        // гонка двух одновременных signup: второй откатывает своего пользователя и входит в первый
        await admin.auth.admin.deleteUser(userId);
        const winner = await linkedUser(admin, tg.id);
        if (!winner) throw new Error(linkError.message);
        return json(200, { status: 'ok', session: await sessionFor(admin, anon, await emailOf(admin, winner)) });
      }
      await admin.from('profiles').insert({ user_id: userId }); // настройки по умолчанию; ошибка не критична
      return json(200, { status: 'ok', session: await sessionFor(admin, anon, email) });
    }

    // link: Telegram → аккаунт, в который пользователь только что вошёл по email
    const jwt = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') ?? '';
    const { data: auth, error: authError } = await anon.auth.getUser(jwt);
    if (authError || !auth.user) return json(401, { error: 'Нужен вход' });
    if (existing === auth.user.id) return json(200, { status: 'ok' });
    if (existing) return json(409, { error: 'Этот Telegram уже привязан к другому аккаунту' });
    const { error: linkError } = await admin.from('telegram_accounts').insert(accountRow(tg, auth.user.id));
    if (linkError) {
      return json(409, { error: linkError.code === '23505' ? 'К аккаунту уже привязан другой Telegram' : linkError.message });
    }
    return json(200, { status: 'ok' });
  } catch (e) {
    console.error(e);
    return json(500, { error: e instanceof Error ? e.message : String(e) });
  }
});
