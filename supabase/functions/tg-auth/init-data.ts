// supabase/functions/tg-auth/init-data.ts — проверка Telegram Mini App initData (Web Crypto: работает в Deno и Node)
// https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app

export interface TelegramUser {
  readonly id: number;
  readonly first_name?: string;
  readonly last_name?: string;
  readonly username?: string;
  readonly language_code?: string;
}

export type InitDataResult =
  | { readonly ok: true; readonly user: TelegramUser; readonly authDate: number }
  | { readonly ok: false; readonly reason: 'malformed' | 'bad-signature' | 'expired' | 'no-user' };

const enc = new TextEncoder();

async function hmac(key: Uint8Array<ArrayBuffer>, message: string): Promise<Uint8Array<ArrayBuffer>> {
  const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(message)));
}

const toHex = (bytes: Uint8Array): string => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

/** Сравнение без раннего выхода: время не выдаёт, сколько символов совпало */
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** «ключ=значение» по алфавиту через \n, без исключённых полей */
const checkString = (params: URLSearchParams, exclude: readonly string[]): string =>
  [...params.entries()]
    .filter(([k]) => !exclude.includes(k))
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${k}=${v}`)
    .join('\n');

/**
 * initData — строка window.Telegram.WebApp.initData как есть.
 * maxAgeSec — сколько секунд initData считается свежей (защита от повторного использования утёкшей строки).
 */
export async function validateInitData(
  initData: string,
  botToken: string,
  maxAgeSec = 24 * 60 * 60,
  now = Math.floor(Date.now() / 1000),
): Promise<InitDataResult> {
  if (!initData || initData.length > 4096) return { ok: false, reason: 'malformed' };
  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  if (!hash || !/^[0-9a-f]{64}$/.test(hash)) return { ok: false, reason: 'malformed' };

  const secret = await hmac(enc.encode('WebAppData'), botToken);
  // По документации в строку идут все поля, кроме hash. Новое поле signature (для проверки без токена)
  // одни клиенты Telegram учитывают в hash, другие нет — принимаем оба варианта: оба подписаны токеном бота.
  let valid = false;
  for (const exclude of [['hash'], ['hash', 'signature']]) {
    if (exclude.length === 2 && !params.has('signature')) break;
    if (safeEqual(toHex(await hmac(secret, checkString(params, exclude))), hash)) valid = true;
  }
  if (!valid) return { ok: false, reason: 'bad-signature' };

  const authDate = Number(params.get('auth_date'));
  if (!Number.isInteger(authDate) || authDate <= 0) return { ok: false, reason: 'malformed' };
  if (now - authDate > maxAgeSec) return { ok: false, reason: 'expired' };

  let user: TelegramUser;
  try {
    user = JSON.parse(params.get('user') ?? '');
  } catch {
    return { ok: false, reason: 'no-user' };
  }
  if (!user || !Number.isSafeInteger(user.id) || user.id <= 0) return { ok: false, reason: 'no-user' };
  return { ok: true, user, authDate };
}
