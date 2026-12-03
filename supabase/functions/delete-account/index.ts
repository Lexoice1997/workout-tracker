// supabase/functions/delete-account/index.ts — Supabase Edge Function (Deno 2)
// Удаление аккаунта по просьбе пользователя (требование App Store и Google Play).
// Все таблицы ссылаются на auth.users с ON DELETE CASCADE: удалили пользователя — ушли и его данные.
// verify_jwt выключен — токен проверяем сами через admin.auth.getUser.
//
// POST { confirm: 'DELETE' }  с Authorization: Bearer <jwt>  →  { status: 'deleted' }
import { createClient } from 'npm:@supabase/supabase-js@2.119.0';
import { serve } from '../_shared/sentry.ts';

const CORS = {
  'Access-Control-Allow-Origin': '*', // авторизация — Bearer-токеном, не куками
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

serve('delete-account', async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json(405, { error: 'Только POST' });

  const jwt = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '').trim();
  if (!jwt) return json(401, { error: 'Нужно войти в аккаунт' });

  const body = await req.json().catch(() => null) as { confirm?: unknown } | null;
  if (body?.confirm !== 'DELETE') return json(400, { error: 'Нет подтверждения удаления' });

  const admin = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '', {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await admin.auth.getUser(jwt);
  if (error || !data.user) return json(401, { error: 'Сессия устарела — войди заново' });

  const { error: deleteError } = await admin.auth.admin.deleteUser(data.user.id);
  if (deleteError) {
    console.error('deleteUser', data.user.id, deleteError.message);
    return json(500, { error: 'Не удалось удалить аккаунт, попробуй позже' });
  }
  return json(200, { status: 'deleted' });
});
