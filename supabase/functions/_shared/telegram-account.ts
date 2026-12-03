// supabase/functions/_shared/telegram-account.ts — Telegram-пользователь ↔ аккаунт Supabase. Общее для tg-auth и telegram-bot.
// Пишет только service role: привязку нельзя вписать себе с клиента, иначе можно перехватить чужой вход.
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.119.0';

export interface TgUser {
  readonly id: number;
  readonly first_name?: string;
  readonly username?: string;
}

const accountRow = (u: TgUser, userId: string) => ({
  telegram_id: u.id,
  user_id: userId,
  username: u.username ?? null,
  first_name: u.first_name ?? null,
});

/**
 * Аккаунт этого Telegram: привязка входа, иначе чат бота для напоминаний (в личке chat_id = id пользователя).
 * Нашёлся по чату бота — сразу записываем привязку входа, чтобы дальше искать в одном месте.
 */
export async function linkedUser(admin: SupabaseClient, u: TgUser): Promise<string | null> {
  const { data, error } = await admin.from('telegram_accounts').select('user_id').eq('telegram_id', u.id).maybeSingle();
  if (error) throw new Error(error.message);
  if (data) return data.user_id;

  const { data: chat, error: chatError } = await admin.from('telegram_links').select('user_id').eq('chat_id', u.id).maybeSingle();
  if (chatError) throw new Error(chatError.message);
  if (!chat) return null;
  // у аккаунта уже другой Telegram для входа — не перезаписываем, просто входим по чату бота
  await admin.from('telegram_accounts').insert(accountRow(u, chat.user_id));
  return chat.user_id;
}

/** Новый аккаунт для Telegram. Гонка двух запросов: проигравший удаляет своего пользователя и входит в первый */
export async function createTelegramUser(admin: SupabaseClient, u: TgUser): Promise<string> {
  // email технический, писем не шлём; случайная часть — чтобы его нельзя было заранее занять обычной регистрацией
  const email = `tg${u.id}.${crypto.randomUUID().slice(0, 8)}@telegram.local`;
  const { data: created, error } = await admin.auth.admin.createUser({
    email,
    email_confirm: true,
    user_metadata: { telegram_id: u.id, first_name: u.first_name, username: u.username },
  });
  if (error || !created.user) throw new Error(`createUser: ${error?.message ?? 'нет пользователя'}`);
  const userId = created.user.id;

  const { error: linkError } = await admin.from('telegram_accounts').insert(accountRow(u, userId));
  if (linkError) {
    await admin.auth.admin.deleteUser(userId);
    const winner = await linkedUser(admin, u);
    if (!winner) throw new Error(linkError.message);
    return winner;
  }
  await admin.from('profiles').insert({ user_id: userId }); // настройки по умолчанию; ошибка не критична
  return userId;
}

/** Привязать Telegram к аккаунту, в который вошли по почте. taken — Telegram у другого аккаунта, has-other — у аккаунта другой Telegram */
export async function linkTelegram(admin: SupabaseClient, u: TgUser, userId: string): Promise<'ok' | 'taken' | 'has-other'> {
  const { data } = await admin.from('telegram_accounts').select('user_id').eq('telegram_id', u.id).maybeSingle();
  if (data?.user_id === userId) return 'ok';
  if (data) return 'taken';
  const { error } = await admin.from('telegram_accounts').insert(accountRow(u, userId));
  if (error?.code === '23505') return 'has-other';
  if (error) throw new Error(error.message);
  return 'ok';
}

/** Сессия без пароля: magic link без письма → обмен token_hash на токены */
export async function sessionFor(admin: SupabaseClient, anon: SupabaseClient, userId: string) {
  const { data: user, error: userError } = await admin.auth.admin.getUserById(userId);
  const email = user?.user?.email;
  if (userError || !email) throw new Error('У аккаунта нет email — вход невозможен');
  const { data: link, error } = await admin.auth.admin.generateLink({ type: 'magiclink', email });
  if (error) throw new Error(`generateLink: ${error.message}`);
  const { data, error: otpError } = await anon.auth.verifyOtp({ type: 'magiclink', token_hash: link.properties.hashed_token });
  if (otpError || !data.session) throw new Error(`verifyOtp: ${otpError?.message ?? 'нет сессии'}`);
  return { access_token: data.session.access_token, refresh_token: data.session.refresh_token };
}

/** sha256 в hex: секрет опроса храним хэшем — утечка таблицы не даёт войти */
export async function sha256(s: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
