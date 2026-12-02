// supabase/functions/telegram-bot/index.ts — Supabase Edge Function (Deno 2): вебхук бота для напоминаний.
// /start <код> — привязать чат к аккаунту (код выдаёт приложение, живёт 15 минут); /stop — отвязать.
// Telegram подписывает запросы заголовком X-Telegram-Bot-Api-Secret-Token — секрет из Vault (telegram_webhook_secret).
//
// Настройка вебхука (один раз): POST ?action=setup с заголовком x-setup-secret: <тот же секрет>
// ?action=info — что сейчас стоит у бота (getWebhookInfo).
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2.119.0';

type Lang = 'ru' | 'en' | 'uz' | 'kaa';

const TEXT: Readonly<Record<Lang, { linked: string; unlinked: string; howTo: string; expired: string }>> = {
  ru: {
    linked: 'Готово ✅ Буду напоминать о тренировках и еде. Время и что присылать — в приложении: Профиль → Настройки.',
    unlinked: 'Напоминания выключены. Включить снова — в приложении: Профиль → Настройки → Telegram.',
    howTo: 'Чтобы получать напоминания, открой приложение: Профиль → Настройки → «Подключить Telegram».',
    expired: 'Ссылка устарела. Нажми «Подключить Telegram» в настройках приложения ещё раз.',
  },
  en: {
    linked: 'Done ✅ I’ll remind you about workouts and food. Times and what to send — in the app: Profile → Settings.',
    unlinked: 'Reminders are off. Turn them back on in the app: Profile → Settings → Telegram.',
    howTo: 'To get reminders, open the app: Profile → Settings → “Connect Telegram”.',
    expired: 'This link has expired. Tap “Connect Telegram” in the app settings again.',
  },
  uz: {
    linked: 'Tayyor ✅ Mashgʻulot va ovqat haqida eslatib turaman. Vaqt va sozlamalar — ilovada: Profil → Sozlamalar.',
    unlinked: 'Eslatmalar oʻchirildi. Qayta yoqish — ilovada: Profil → Sozlamalar → Telegram.',
    howTo: 'Eslatmalarni olish uchun ilovani oching: Profil → Sozlamalar → «Telegramni ulash».',
    expired: 'Havola eskirgan. Ilova sozlamalarida «Telegramni ulash»ni yana bosing.',
  },
  kaa: {
    linked: 'Tayın ✅ Trenirovka hám awqat haqqında esletip turaman. Waqıt hám sazlawlar — qosımshada: Profil → Sazlawlar.',
    unlinked: 'Eskertpeler óshirildi. Qayta qosıw — qosımshada: Profil → Sazlawlar → Telegram.',
    howTo: 'Eskertpelerdi alıw ushın qosımshanı ashıń: Profil → Sazlawlar → «Telegramdı jalǵaw».',
    expired: 'Siltemeniń múddeti ótken. Qosımsha sazlawlarında «Telegramdı jalǵaw»dı jáne basıń.',
  },
};

const langOf = (code: unknown): Lang =>
  code === 'en' || code === 'uz' || code === 'kaa' ? code : typeof code === 'string' && code.startsWith('en') ? 'en' : 'ru';

interface Update {
  readonly message?: {
    readonly chat?: { readonly id?: number; readonly type?: string };
    readonly from?: { readonly language_code?: string };
    readonly text?: string;
  };
}

/** Секрет вебхука из Vault; кэш на время жизни инстанса функции */
let cachedSecret: string | null = null;
async function webhookSecret(admin: SupabaseClient): Promise<string | null> {
  if (cachedSecret) return cachedSecret;
  const { data, error } = await admin.rpc('app_secret', { p_name: 'telegram_webhook_secret' });
  if (error) console.error('app_secret', error.message);
  cachedSecret = typeof data === 'string' && data.length >= 32 ? data : null;
  return cachedSecret;
}

Deno.serve(async (req) => {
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
    if (req.headers.get('x-setup-secret') !== secret) return new Response('forbidden', { status: 403 });
    if (action === 'info') return new Response(await (await tg('getWebhookInfo', {})).text(), { headers: { 'Content-Type': 'application/json' } });
    if (action === 'setup') {
      const res = await tg('setWebhook', {
        url: `${url}/functions/v1/telegram-bot`,
        secret_token: secret,
        allowed_updates: ['message'],
        drop_pending_updates: true,
      });
      return new Response(await res.text(), { headers: { 'Content-Type': 'application/json' } });
    }
    return new Response('unknown action', { status: 400 });
  }

  // апдейт от Telegram: чужие запросы отбрасываем
  if (req.headers.get('x-telegram-bot-api-secret-token') !== secret) return new Response('forbidden', { status: 403 });

  let update: Update;
  try {
    update = await req.json();
  } catch {
    return new Response('ok'); // Telegram ретраит не-200 — мусор просто игнорируем
  }
  const msg = update.message;
  const chatId = msg?.chat?.id;
  const text = msg?.text?.trim() ?? '';
  if (!chatId || msg?.chat?.type !== 'private' || !text.startsWith('/')) return new Response('ok');

  const reply = (t: string) => tg('sendMessage', { chat_id: chatId, text: t });
  const fallbackLang = langOf(msg?.from?.language_code);

  try {
    const [command, payload] = text.split(/\s+/, 2);
    if (command === '/start' && payload && /^[a-f0-9]{24}$/.test(payload)) {
      // код гасим сразу: одна ссылка — одна привязка
      const { data: code } = await admin
        .from('telegram_link_codes')
        .delete()
        .eq('code', payload)
        .gt('expires_at', new Date().toISOString())
        .select('user_id, lang')
        .maybeSingle();
      if (!code) {
        await reply(TEXT[fallbackLang].expired);
        return new Response('ok');
      }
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
  } catch (e) {
    console.error('telegram-bot', e);
  }
  return new Response('ok');
});
