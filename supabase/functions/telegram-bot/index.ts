// supabase/functions/telegram-bot/index.ts — Supabase Edge Function (Deno 2): вебхук Telegram-бота.
//  • /start <код> — привязать чат к аккаунту (код выдаёт приложение, живёт 15 минут); /stop — отвязать.
//  • /start login_<id> — вход в приложение через Telegram: показать код и кнопку «Войти» (запрос создаёт tg-auth).
//  • Фото еды или текст «плов 300 г, чай» от привязанного чата → estimate-meal (те же лимиты) → карточка КБЖУ
//    с кнопками «Записать» / «✕»; «Записать» кладёт приём пищи в meals на сегодня по поясу пользователя.
// Telegram подписывает запросы заголовком X-Telegram-Bot-Api-Secret-Token — секрет из Vault (telegram_webhook_secret).
// Долгую оценку делаем в фоне (EdgeRuntime.waitUntil): Telegram получает 200 сразу и не шлёт апдейт повторно.
//
// Настройка вебхука: POST ?action=setup с заголовком x-setup-secret: <тот же секрет>; ?action=info — getWebhookInfo.
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2.119.0';
import { createTelegramUser, linkedUser } from '../_shared/telegram-account.ts';
import { serve } from '../_shared/sentry.ts';
import { secretMatches } from '../_shared/safe-equal.ts';

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void } | undefined;

type Lang = 'ru' | 'en' | 'uz' | 'kaa';

interface Texts {
  linked: string;
  unlinked: string;
  howTo: string;
  expired: string;
  save: string;
  saved: (title: string, kcal: number) => string;
  cancelled: string;
  notFood: string;
  limit: (n: number) => string;
  failed: string;
  stale: string;
  check: string;
  weight: (kg: string, diff: string | null) => string;
  water: (ml: number, total: string, target: string) => string;
  loginAsk: (code: string) => string;
  loginButton: string;
  loginDone: string;
  loginExpired: string;
}

const TEXT: Readonly<Record<Lang, Texts>> = {
  ru: {
    linked: 'Готово ✅ Буду напоминать о тренировках и еде. А ещё присылай сюда фото еды или пиши «плов 300 г, чай» — посчитаю КБЖУ и запишу в дневник. Ещё можно: «вес 78.4», «вода 500».',
    unlinked: 'Напоминания выключены. Включить снова — в приложении: Профиль → Настройки → Telegram.',
    howTo: 'Сначала подключи бота: в приложении Профиль → Настройки → «Подключить Telegram».',
    expired: 'Ссылка устарела. Нажми «Подключить Telegram» в настройках приложения ещё раз.',
    save: '✅ Записать',
    saved: (title, kcal) => `✅ Записано в дневник: ${title} — ${kcal} ккал`,
    cancelled: 'Не записываю.',
    notFood: 'Не вижу тут еды 🤔 Сфотографируй тарелку ближе или опиши текстом.',
    limit: (n) => `Сегодня уже ${n} — это дневной лимит. Завтра снова, а пока можно вручную в приложении.`,
    failed: 'Не получилось посчитать — попробуй ещё раз чуть позже.',
    stale: 'Эта карточка устарела — пришли фото ещё раз.',
    check: 'Граммы можно поправить в приложении после записи.',
    weight: (kg, diff) => `⚖️ Записал вес ${kg} кг${diff ? ` (${diff} с прошлого замера)` : ''}.`,
    water: (ml, total, target) => `💧 +${ml} мл · сегодня ${total} из ${target} л`,
    loginAsk: (code) => `🔐 Вход в приложение\n\nКод: ${code}\n\nНажимай «Войти», только если ты сам сейчас входишь и такой же код на экране. Если нет — просто игнорируй.`,
    loginButton: '✅ Войти',
    loginDone: '✅ Готово — вернись в приложение.',
    loginExpired: 'Запрос на вход устарел. Нажми «Войти через Telegram» в приложении ещё раз.',
  },
  en: {
    linked: 'Done ✅ I’ll remind you about workouts and food. You can also send a food photo here or type “plov 300 g, tea” — I’ll count the macros and log it. Also: “weight 78.4”, “water 500”.',
    unlinked: 'Reminders are off. Turn them back on in the app: Profile → Settings → Telegram.',
    howTo: 'Connect the bot first: in the app, Profile → Settings → “Connect Telegram”.',
    expired: 'This link has expired. Tap “Connect Telegram” in the app settings again.',
    save: '✅ Log it',
    saved: (title, kcal) => `✅ Logged: ${title} — ${kcal} kcal`,
    cancelled: 'Not logging it.',
    notFood: 'I don’t see food here 🤔 Take a closer photo of the plate or describe it in text.',
    limit: (n) => `That’s ${n} today — the daily limit. Back tomorrow; for now you can add it manually in the app.`,
    failed: 'Couldn’t count it — try again a bit later.',
    stale: 'This card has expired — send the photo again.',
    check: 'You can fix the grams in the app after logging.',
    weight: (kg, diff) => `⚖️ Weight logged: ${kg} kg${diff ? ` (${diff} since last time)` : ''}.`,
    water: (ml, total, target) => `💧 +${ml} ml · today ${total} of ${target} L`,
    loginAsk: (code) => `🔐 Sign in to the app\n\nCode: ${code}\n\nTap “Sign in” only if you are signing in right now and the same code is on the screen. Otherwise just ignore this.`,
    loginButton: '✅ Sign in',
    loginDone: '✅ Done — go back to the app.',
    loginExpired: 'This sign-in request has expired. Tap “Sign in with Telegram” in the app again.',
  },
  uz: {
    linked: 'Tayyor ✅ Mashgʻulot va ovqat haqida eslatib turaman. Bu yerga ovqat rasmini yuboring yoki «osh 300 g, choy» deb yozing — KBJUni hisoblab, kundalikka yozaman. Yana: «vazn 78.4», «suv 500».',
    unlinked: 'Eslatmalar oʻchirildi. Qayta yoqish — ilovada: Profil → Sozlamalar → Telegram.',
    howTo: 'Avval botni ulang: ilovada Profil → Sozlamalar → «Telegramni ulash».',
    expired: 'Havola eskirgan. Ilova sozlamalarida «Telegramni ulash»ni yana bosing.',
    save: '✅ Yozish',
    saved: (title, kcal) => `✅ Kundalikka yozildi: ${title} — ${kcal} kkal`,
    cancelled: 'Yozmayman.',
    notFood: 'Bu yerda ovqat koʻrinmayapti 🤔 Likopchani yaqinroqdan oling yoki matn bilan yozing.',
    limit: (n) => `Bugun ${n} ta — kunlik limit. Ertaga yana, hozircha ilovada qoʻlda qoʻshish mumkin.`,
    failed: 'Hisoblab boʻlmadi — birozdan keyin yana urinib koʻring.',
    stale: 'Bu karta eskirgan — rasmni qayta yuboring.',
    check: 'Grammni yozgandan keyin ilovada tuzatish mumkin.',
    weight: (kg, diff) => `⚖️ Vazn yozildi: ${kg} kg${diff ? ` (oxirgi oʻlchovdan ${diff})` : ''}.`,
    water: (ml, total, target) => `💧 +${ml} ml · bugun ${total} / ${target} l`,
    loginAsk: (code) => `🔐 Ilovaga kirish\n\nKod: ${code}\n\n«Kirish»ni faqat hozir oʻzingiz kirayotgan boʻlsangiz va ekranda xuddi shu kod boʻlsa bosing. Aks holda eʼtibor bermang.`,
    loginButton: '✅ Kirish',
    loginDone: '✅ Tayyor — ilovaga qayting.',
    loginExpired: 'Kirish soʻrovi eskirgan. Ilovada «Telegram orqali kirish»ni yana bosing.',
  },
  kaa: {
    linked: 'Tayın ✅ Trenirovka hám awqat haqqında esletip turaman. Bul jerge awqat súwretin jiberiń yamasa «palaw 300 g, shay» dep jazıń — KBJU esaplap, kúndelikke jazaman. Jáne: «salmaq 78.4», «suw 500».',
    unlinked: 'Eskertpeler óshirildi. Qayta qosıw — qosımshada: Profil → Sazlawlar → Telegram.',
    howTo: 'Aldın bottı jalǵań: qosımshada Profil → Sazlawlar → «Telegramdı jalǵaw».',
    expired: 'Siltemeniń múddeti ótken. Qosımsha sazlawlarında «Telegramdı jalǵaw»dı jáne basıń.',
    save: '✅ Jazıw',
    saved: (title, kcal) => `✅ Kúndelikke jazıldı: ${title} — ${kcal} kkal`,
    cancelled: 'Jazbayman.',
    notFood: 'Bul jerde awqat kórinbeydi 🤔 Tarelkanı jaqınıraqtan alıń yamasa tekst penen jazıń.',
    limit: (n) => `Búgin ${n} — kúnlik limit. Erteń jáne, házirshe qosımshada qolda qosıwǵa boladı.`,
    failed: 'Esaplap bolmadı — birazdan soń jáne urınıp kóriń.',
    stale: 'Bul karta eskirgen — súwretti qayta jiberiń.',
    check: 'Grammdı jazǵannan keyin qosımshada dúzetiwge boladı.',
    weight: (kg, diff) => `⚖️ Salmaq jazıldı: ${kg} kg${diff ? ` (sońǵı ólshewden ${diff})` : ''}.`,
    water: (ml, total, target) => `💧 +${ml} ml · búgin ${total} / ${target} l`,
    loginAsk: (code) => `🔐 Qosımshaǵa kiriw\n\nKod: ${code}\n\n«Kiriw»di tek házir ózińiz kirip atırǵan bolsańız hám ekranda tap usınday kod bolsa basıń. Bolmasa itibar bermeń.`,
    loginButton: '✅ Kiriw',
    loginDone: '✅ Tayın — qosımshaǵa qaytıń.',
    loginExpired: 'Kiriw sorawınıń múddeti ótken. Qosımshada «Telegram arqalı kiriw»di jáne basıń.',
  },
};

/** ккал и сокращения белков / жиров / углеводов */
const MACRO_LABELS: Readonly<Record<Lang, readonly [string, string, string, string]>> = {
  ru: ['ккал', 'Б', 'Ж', 'У'],
  en: ['kcal', 'P', 'F', 'C'],
  uz: ['kkal', 'O', 'Y', 'U'],
  kaa: ['kkal', 'B', 'M', 'U'],
};

const langOf = (code: unknown): Lang =>
  code === 'en' || code === 'uz' || code === 'kaa' ? code : typeof code === 'string' && code.startsWith('en') ? 'en' : 'ru';

interface TgFrom { readonly id: number; readonly first_name?: string; readonly username?: string; readonly language_code?: string }
const LOGIN_RE = /^login_([a-f0-9]{32})$/;
/** 32 hex из ссылки → uuid с дефисами */
const toUuid = (h: string) => `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;

interface PhotoSize { readonly file_id: string; readonly width: number; readonly height: number }
interface Update {
  readonly message?: {
    readonly message_id?: number;
    readonly chat?: { readonly id?: number; readonly type?: string };
    readonly from?: TgFrom;
    readonly text?: string;
    readonly caption?: string;
    readonly photo?: readonly PhotoSize[];
  };
  readonly callback_query?: {
    readonly id: string;
    readonly data?: string;
    readonly from?: TgFrom;
    readonly message?: { readonly message_id: number; readonly chat: { readonly id: number } };
  };
}

interface Item { name: string; grams: number; kcal: number; protein: number; fat: number; carbs: number }

/** Секрет вебхука из Vault; кэш на время жизни инстанса функции */
let cachedSecret: string | null = null;
async function webhookSecret(admin: SupabaseClient): Promise<string | null> {
  if (cachedSecret) return cachedSecret;
  const { data, error } = await admin.rpc('app_secret', { p_name: 'telegram_webhook_secret' });
  if (error) console.error('app_secret', error.message);
  cachedSecret = typeof data === 'string' && data.length >= 32 ? data : null;
  return cachedSecret;
}

const r1 = (n: number) => Math.round(n * 10) / 10;
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0);

/** Модель могла вернуть мусор — оставляем только корректные продукты */
function cleanItems(raw: unknown): Item[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((i): i is Record<string, unknown> => typeof i === 'object' && i !== null && typeof i['name'] === 'string')
    .map((i) => ({
      name: String(i['name']).slice(0, 80),
      grams: r1(num(i['grams'])), kcal: r1(num(i['kcal'])), protein: r1(num(i['protein'])), fat: r1(num(i['fat'])), carbs: r1(num(i['carbs'])),
    }));
}

const sum = (items: readonly Item[]) =>
  items.reduce((a, i) => ({ kcal: a.kcal + i.kcal, protein: a.protein + i.protein, fat: a.fat + i.fat, carbs: a.carbs + i.carbs }),
    { kcal: 0, protein: 0, fat: 0, carbs: 0 });

/** Как slotByHour в @tracker/domain: до 11 — завтрак, до 16 — обед, 18–23 — ужин, иначе перекус */
function slotByHour(h: number): 'breakfast' | 'lunch' | 'dinner' | 'snack' {
  if (h >= 4 && h < 11) return 'breakfast';
  if (h >= 11 && h < 16) return 'lunch';
  if (h >= 18 && h < 23) return 'dinner';
  return 'snack';
}

function localNow(timezone: string): { date: string; hour: number } {
  let tz = 'Asia/Tashkent';
  try {
    new Intl.DateTimeFormat('en-CA', { timeZone: timezone });
    tz = timezone;
  } catch { /* битый пояс в профиле — Ташкент */ }
  const now = new Date();
  return {
    date: new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(now),
    hour: Number(new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', hourCycle: 'h23' }).format(now)),
  };
}

/** ArrayBuffer → base64 кусками: btoa на большой строке падает по стеку */
function toBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

const WEIGHT_RE = /^(?:вес|weight|vazn|salmaq)\s*:?\s*(\d{2,3}(?:[.,]\d{1,2})?)\s*(?:кг|kg)?$/i;
const WATER_RE = /^(?:вода|water|suv|suw)(?:\s*:?\s*\+?\s*(\d{2,4})\s*(?:мл|ml)?)?$/i;
const fmt1 = (n: number, lang: Lang) => new Intl.NumberFormat(lang === 'en' ? 'en-GB' : lang === 'ru' ? 'ru-RU' : 'uz-Latn-UZ', { maximumFractionDigits: 2 }).format(n);

/** Цель по воде — как waterTarget в @tracker/domain: своя, иначе ~33 мл/кг (1,5–4 л, шаг 250), иначе 2 л */
function waterGoal(customMl: number | null, weightKg: number | null): number {
  if (customMl && customMl > 0) return customMl;
  if (!weightKg || weightKg <= 0) return 2000;
  return Math.min(4000, Math.max(1500, Math.round((weightKg * 33) / 250) * 250));
}

/** «вес 78.4» → замер за сегодня; «вода 500» → стакан. null — это не быстрая запись, дальше — оценка еды */
async function quickLog(text: string, userId: string, lang: Lang, admin: SupabaseClient): Promise<string | null> {
  const w = WEIGHT_RE.exec(text);
  const water = w ? null : WATER_RE.exec(text);
  if (!w && !water) return null;
  const T = TEXT[lang];
  const { data: profile } = await admin.from('profiles').select('timezone, water_target_ml').eq('user_id', userId).maybeSingle();
  const { date } = localNow(profile?.timezone ?? 'Asia/Tashkent');

  if (w) {
    const kg = Number(w[1].replace(',', '.'));
    if (!(kg >= 30 && kg <= 300)) return null;
    const { data: prev } = await admin
      .from('body_metrics').select('weight_kg').eq('user_id', userId).lt('date', date).not('weight_kg', 'is', null)
      .order('date', { ascending: false }).limit(1).maybeSingle();
    // upsert только веса: остальные замеры этого дня (живот, грудь) не трогаем
    const { error } = await admin.from('body_metrics').upsert({ user_id: userId, date, weight_kg: kg }, { onConflict: 'user_id,date' });
    if (error) {
      console.error('body_metrics upsert', error.message);
      return T.failed;
    }
    const diff = prev?.weight_kg != null ? Math.round((kg - Number(prev.weight_kg)) * 10) / 10 : null;
    return T.weight(fmt1(kg, lang), diff === null || diff === 0 ? null : `${diff > 0 ? '+' : '−'}${fmt1(Math.abs(diff), lang)}`);
  }

  const ml = water?.[1] ? Number(water[1]) : 250;
  if (!(ml >= 50 && ml <= 2000)) return null;
  const { error } = await admin.from('water_logs').insert({ user_id: userId, date, ml });
  if (error) {
    console.error('water_logs insert', error.message);
    return T.failed;
  }
  const [{ data: today }, { data: lastWeight }] = await Promise.all([
    admin.from('water_logs').select('ml').eq('user_id', userId).eq('date', date),
    admin.from('body_metrics').select('weight_kg').eq('user_id', userId).not('weight_kg', 'is', null).order('date', { ascending: false }).limit(1).maybeSingle(),
  ]);
  const total = (today ?? []).reduce((s, r) => s + Number(r.ml), 0);
  const goal = waterGoal(profile?.water_target_ml ?? null, lastWeight?.weight_kg != null ? Number(lastWeight.weight_kg) : null);
  return T.water(ml, fmt1(total / 1000, lang), fmt1(goal / 1000, lang));
}

serve('telegram-bot', async (req) => {
  const token = Deno.env.get('TELEGRAM_BOT_TOKEN');
  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!token || !url || !serviceKey) return new Response('not configured', { status: 500 });
  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const secret = await webhookSecret(admin);
  if (!secret) return new Response('no webhook secret in vault', { status: 500 });

  const tg = (method: string, body: unknown) =>
    fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

  // настройка вебхука — только с секретом
  const action = new URL(req.url).searchParams.get('action');
  if (action) {
    if (!secretMatches(req.headers.get('x-setup-secret'), secret)) return new Response('forbidden', { status: 403 });
    if (action === 'info') return new Response(await (await tg('getWebhookInfo', {})).text(), { headers: { 'Content-Type': 'application/json' } });
    if (action === 'setup') {
      const res = await tg('setWebhook', {
        url: `${url}/functions/v1/telegram-bot`,
        secret_token: secret,
        allowed_updates: ['message', 'callback_query'],
        drop_pending_updates: true,
      });
      return new Response(await res.text(), { headers: { 'Content-Type': 'application/json' } });
    }
    return new Response('unknown action', { status: 400 });
  }

  // апдейт от Telegram: чужие запросы отбрасываем
  if (!secretMatches(req.headers.get('x-telegram-bot-api-secret-token'), secret)) return new Response('forbidden', { status: 403 });

  let update: Update;
  try {
    update = await req.json();
  } catch {
    return new Response('ok'); // Telegram ретраит не-200 — мусор просто игнорируем
  }

  const work = handle(update, admin, tg, token, url, secret).catch((e) => console.error('telegram-bot', e));
  if (typeof EdgeRuntime !== 'undefined') EdgeRuntime.waitUntil(work);
  else await work;
  return new Response('ok');
});

type Tg = (method: string, body: unknown) => Promise<Response>;

async function handle(update: Update, admin: SupabaseClient, tg: Tg, token: string, url: string, secret: string): Promise<void> {
  // ---- кнопки под карточкой еды
  const cb = update.callback_query;
  if (cb?.data?.startsWith('lg:') && cb.message && cb.from) {
    // ---- «Войти»: одобряем запрос входа; сессию заберёт приложение опросом tg-auth
    const chatId = cb.message.chat.id;
    const T = TEXT[langOf(cb.from.language_code)];
    await tg('answerCallbackQuery', { callback_query_id: cb.id });
    const id = cb.data.slice(3);
    const { data: r } = await admin.from('telegram_login_requests').select('status, expires_at').eq('id', id).maybeSingle();
    const done = (text: string) => tg('editMessageText', { chat_id: chatId, message_id: cb.message?.message_id, text });
    if (!r || r.status !== 'pending' || r.expires_at < new Date().toISOString()) return void (await done(T.loginExpired));
    const userId = (await linkedUser(admin, cb.from)) ?? (await createTelegramUser(admin, cb.from));
    const { data: ok } = await admin
      .from('telegram_login_requests')
      .update({ status: 'approved', user_id: userId, telegram_id: cb.from.id })
      .eq('id', id)
      .eq('status', 'pending')
      .select('id')
      .maybeSingle();
    await done(ok ? T.loginDone : T.loginExpired);
    return;
  }
  if (cb?.data && cb.message) {
    const [act, id] = cb.data.split(':');
    const chatId = cb.message.chat.id;
    const { data: draft } = await admin
      .from('bot_meal_drafts')
      .delete()
      .eq('id', id)
      .eq('chat_id', chatId)
      .select('user_id, source, payload')
      .maybeSingle();
    const { data: link } = await admin.from('telegram_links').select('lang').eq('chat_id', chatId).maybeSingle();
    const T = TEXT[langOf(link?.lang ?? cb.from?.language_code)];
    await tg('answerCallbackQuery', { callback_query_id: cb.id });

    if (!draft) {
      await tg('editMessageReplyMarkup', { chat_id: chatId, message_id: cb.message.message_id, reply_markup: { inline_keyboard: [] } });
      await tg('sendMessage', { chat_id: chatId, text: T.stale });
      return;
    }
    if (act !== 'ms') {
      await tg('editMessageReplyMarkup', { chat_id: chatId, message_id: cb.message.message_id, reply_markup: { inline_keyboard: [] } });
      await tg('sendMessage', { chat_id: chatId, text: T.cancelled, reply_to_message_id: cb.message.message_id });
      return;
    }

    const p = draft.payload as { title?: string; items?: unknown; notes?: string };
    const items = cleanItems(p.items);
    const t = sum(items);
    const { data: profile } = await admin.from('profiles').select('timezone').eq('user_id', draft.user_id).maybeSingle();
    const { date, hour } = localNow(profile?.timezone ?? 'Asia/Tashkent');
    const title = (p.title ?? '').trim().slice(0, 120) || items[0]?.name || '🍽';
    const { error } = await admin.from('meals').insert({
      user_id: draft.user_id,
      date,
      slot: slotByHour(hour),
      title,
      items,
      kcal: r1(t.kcal), protein_g: r1(t.protein), fat_g: r1(t.fat), carbs_g: r1(t.carbs),
      source: draft.source,
      note: p.notes?.trim() ? p.notes.trim().slice(0, 500) : null,
    });
    if (error) {
      console.error('meals insert', error.message);
      await tg('sendMessage', { chat_id: chatId, text: T.failed });
      return;
    }
    await tg('editMessageReplyMarkup', { chat_id: chatId, message_id: cb.message.message_id, reply_markup: { inline_keyboard: [] } });
    await tg('sendMessage', { chat_id: chatId, text: T.saved(title, Math.round(t.kcal)), reply_to_message_id: cb.message.message_id });
    return;
  }

  // ---- сообщения
  const msg = update.message;
  const chatId = msg?.chat?.id;
  if (!msg || !chatId || msg.chat?.type !== 'private') return;
  const text = msg.text?.trim() ?? '';
  const reply = (t: string) => tg('sendMessage', { chat_id: chatId, text: t });
  const fallbackLang = langOf(msg.from?.language_code);

  if (text.startsWith('/')) {
    const [command, payload] = text.split(/\s+/, 2);
    const login = command === '/start' && payload ? LOGIN_RE.exec(payload) : null;
    if (login) {
      const T = TEXT[fallbackLang];
      const { data: r } = await admin
        .from('telegram_login_requests')
        .select('id, code, status, expires_at')
        .eq('id', toUuid(login[1] ?? ''))
        .maybeSingle();
      if (!r || r.status !== 'pending' || r.expires_at < new Date().toISOString()) return void (await reply(T.loginExpired));
      await tg('sendMessage', {
        chat_id: chatId,
        text: T.loginAsk(r.code),
        reply_markup: { inline_keyboard: [[{ text: T.loginButton, callback_data: `lg:${r.id}` }]] },
      });
    } else if (command === '/start' && payload && /^[a-f0-9]{24}$/.test(payload)) {
      // код гасим сразу: одна ссылка — одна привязка
      const { data: code } = await admin
        .from('telegram_link_codes')
        .delete()
        .eq('code', payload)
        .gt('expires_at', new Date().toISOString())
        .select('user_id, lang')
        .maybeSingle();
      if (!code) return void (await reply(TEXT[fallbackLang].expired));
      const lang = langOf(code.lang);
      // этот чат был привязан к другому аккаунту — переносим
      await admin.from('telegram_links').delete().eq('chat_id', chatId).neq('user_id', code.user_id);
      const { error } = await admin
        .from('telegram_links')
        .upsert({ user_id: code.user_id, chat_id: chatId, lang, linked_at: new Date().toISOString() }, { onConflict: 'user_id' });
      if (error) throw new Error(error.message);
      await reply(TEXT[lang].linked);
    } else if (command === '/stop') {
      const { data: link } = await admin.from('telegram_links').delete().eq('chat_id', chatId).select('lang').maybeSingle();
      await reply(TEXT[link ? langOf(link.lang) : fallbackLang].unlinked);
    } else if (command === '/start') {
      await reply(TEXT[fallbackLang].howTo);
    }
    return;
  }

  // ---- еда: фото или текст от привязанного чата
  const photo = msg.photo?.length ? msg.photo : null;
  if (!photo && text.length < 2) return;
  const { data: link } = await admin.from('telegram_links').select('user_id, lang').eq('chat_id', chatId).maybeSingle();
  if (!link) return void (await reply(TEXT[fallbackLang].howTo));
  const lang = langOf(link.lang);
  const T = TEXT[lang];
  // ---- быстрые записи без ИИ: «вес 78.4», «вода 500» (или просто «вода» — стакан 250 мл)
  if (!photo) {
    const quick = await quickLog(text, link.user_id, lang, admin);
    if (quick) return void (await reply(quick));
  }

  await tg('sendChatAction', { chat_id: chatId, action: 'typing' });

  let body: Record<string, unknown>;
  if (photo) {
    // самый крупный размер не больше 1280 px: ИИ хватает, а трафик и токены меньше
    const size = [...photo].filter((p) => Math.max(p.width, p.height) <= 1280).at(-1) ?? photo[0];
    const file = await (await tg('getFile', { file_id: size.file_id })).json() as { result?: { file_path?: string } };
    if (!file.result?.file_path) return void (await reply(T.failed));
    const img = await fetch(`https://api.telegram.org/file/bot${token}/${file.result.file_path}`);
    if (!img.ok) return void (await reply(T.failed));
    body = { mode: 'photo', image: toBase64(await img.arrayBuffer()), mediaType: 'image/jpeg', comment: msg.caption?.slice(0, 300), lang, userId: link.user_id };
  } else {
    body = { mode: 'text', text: text.slice(0, 1000), lang, userId: link.user_id };
  }

  const res = await fetch(`${url}/functions/v1/estimate-meal`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-bot-secret': secret },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => null) as
    | { estimate?: { is_food?: boolean; title?: string; items?: unknown; notes?: string }; code?: string; limit?: number }
    | null;

  if (!res.ok) {
    if (data?.code === 'limit') return void (await reply(T.limit(data.limit ?? 0)));
    return void (await reply(T.failed));
  }
  const est = data?.estimate;
  const items = cleanItems(est?.items);
  if (!est || est.is_food === false || items.length === 0) return void (await reply(T.notFood));

  // черновики старше суток — мусор
  await admin.from('bot_meal_drafts').delete().lt('created_at', new Date(Date.now() - 86_400_000).toISOString());
  const { data: draft, error } = await admin
    .from('bot_meal_drafts')
    .insert({ user_id: link.user_id, chat_id: chatId, source: photo ? 'photo' : 'manual', payload: { title: est.title, items, notes: est.notes } })
    .select('id')
    .single();
  if (error || !draft) return void (await reply(T.failed));

  const t = sum(items);
  const [kcalWord, P, F, C] = MACRO_LABELS[lang];
  const lines = [
    `🍽 ${est.title?.trim() || items[0].name} — ${Math.round(t.kcal)} ${kcalWord}`,
    `${P} ${Math.round(t.protein)} · ${F} ${Math.round(t.fat)} · ${C} ${Math.round(t.carbs)}`,
    '',
    ...items.map((i) => `• ${i.name}, ${Math.round(i.grams)} g — ${Math.round(i.kcal)}`),
    ...(est.notes?.trim() ? ['', `💬 ${est.notes.trim()}`] : []),
    '',
    T.check,
  ];
  await tg('sendMessage', {
    chat_id: chatId,
    text: lines.join('\n'),
    reply_to_message_id: msg.message_id,
    reply_markup: { inline_keyboard: [[{ text: T.save, callback_data: `ms:${draft.id}` }, { text: '✕', callback_data: `mc:${draft.id}` }]] },
  });
}
