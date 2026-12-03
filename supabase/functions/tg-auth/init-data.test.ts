// supabase/functions/tg-auth/init-data.test.ts — подпись Telegram initData: от неё зависит, в чей аккаунт пустят.
import { assertEquals } from 'jsr:@std/assert@1.0.19';
import { validateInitData } from './init-data.ts';

const TOKEN = '123456:TEST-bot-token';
const NOW = 1_800_000_000;
const USER = { id: 42, first_name: 'Азамат', username: 'azamat' };

const enc = new TextEncoder();
async function hmac(key: Uint8Array<ArrayBuffer>, msg: string): Promise<Uint8Array<ArrayBuffer>> {
  const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(msg)));
}
const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');

/** Подписать поля так, как это делает Telegram (алгоритм из документации, независимо от проверяемого кода) */
async function sign(fields: Record<string, string>, token = TOKEN, signed: readonly string[] = Object.keys(fields)): Promise<string> {
  const check = signed.filter((k) => k in fields).sort().map((k) => `${k}=${fields[k]}`).join('\n');
  const secret = await hmac(enc.encode('WebAppData'), token);
  const params = new URLSearchParams(fields);
  params.set('hash', hex(await hmac(secret, check)));
  return params.toString();
}

const base = (over: Record<string, string> = {}) => ({
  auth_date: String(NOW - 60),
  query_id: 'AAE',
  user: JSON.stringify(USER),
  ...over,
});

Deno.test('валидная подпись — пользователь из initData', async () => {
  const r = await validateInitData(await sign(base()), TOKEN, 86400, NOW);
  assertEquals(r, { ok: true, user: USER, authDate: NOW - 60 });
});

Deno.test('подпись другим токеном (чужой бот) — bad-signature', async () => {
  const r = await validateInitData(await sign(base(), '999:other'), TOKEN, 86400, NOW);
  assertEquals(r, { ok: false, reason: 'bad-signature' });
});

Deno.test('подменили user после подписи — bad-signature', async () => {
  const params = new URLSearchParams(await sign(base()));
  params.set('user', JSON.stringify({ ...USER, id: 1 }));
  assertEquals(await validateInitData(params.toString(), TOKEN, 86400, NOW), { ok: false, reason: 'bad-signature' });
});

Deno.test('добавили поле после подписи — bad-signature', async () => {
  const params = new URLSearchParams(await sign(base()));
  params.set('chat_type', 'private');
  assertEquals(await validateInitData(params.toString(), TOKEN, 86400, NOW), { ok: false, reason: 'bad-signature' });
});

Deno.test('signature подписана вместе с остальными — принимаем', async () => {
  const r = await validateInitData(await sign(base({ signature: 'sig' })), TOKEN, 86400, NOW);
  assertEquals(r.ok, true);
});

Deno.test('signature не входит в подпись — тоже принимаем', async () => {
  const fields = base({ signature: 'sig' });
  const r = await validateInitData(await sign(fields, TOKEN, Object.keys(fields).filter((k) => k !== 'signature')), TOKEN, 86400, NOW);
  assertEquals(r.ok, true);
});

Deno.test('старше суток — expired (утёкшую строку не переиграть)', async () => {
  const r = await validateInitData(await sign(base({ auth_date: String(NOW - 86401) })), TOKEN, 86400, NOW);
  assertEquals(r, { ok: false, reason: 'expired' });
});

Deno.test('нет hash — malformed', async () => {
  assertEquals(await validateInitData(new URLSearchParams(base()).toString(), TOKEN, 86400, NOW), { ok: false, reason: 'malformed' });
});

Deno.test('hash не hex-64 — malformed', async () => {
  const params = new URLSearchParams(base());
  params.set('hash', 'zz');
  assertEquals(await validateInitData(params.toString(), TOKEN, 86400, NOW), { ok: false, reason: 'malformed' });
});

Deno.test('пустая строка — malformed', async () => {
  assertEquals(await validateInitData('', TOKEN, 86400, NOW), { ok: false, reason: 'malformed' });
});

Deno.test('длиннее 4096 — malformed, не считаем подпись', async () => {
  assertEquals(await validateInitData('a='.padEnd(5000, 'x'), TOKEN, 86400, NOW), { ok: false, reason: 'malformed' });
});

Deno.test('без auth_date — malformed', async () => {
  const fields: Record<string, string> = base();
  delete fields['auth_date'];
  assertEquals(await validateInitData(await sign(fields), TOKEN, 86400, NOW), { ok: false, reason: 'malformed' });
});

Deno.test('без user — no-user', async () => {
  const fields: Record<string, string> = base();
  delete fields['user'];
  assertEquals(await validateInitData(await sign(fields), TOKEN, 86400, NOW), { ok: false, reason: 'no-user' });
});

Deno.test('user без числового id — no-user', async () => {
  const r = await validateInitData(await sign(base({ user: JSON.stringify({ id: '42' }) })), TOKEN, 86400, NOW);
  assertEquals(r, { ok: false, reason: 'no-user' });
});

Deno.test('user с id ≤ 0 — no-user', async () => {
  const r = await validateInitData(await sign(base({ user: JSON.stringify({ id: 0 }) })), TOKEN, 86400, NOW);
  assertEquals(r, { ok: false, reason: 'no-user' });
});
