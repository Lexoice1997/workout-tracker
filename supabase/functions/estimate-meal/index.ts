// supabase/functions/estimate-meal/index.ts — Supabase Edge Function (Deno 2)
// Фото еды или текст «200 г риса, курица 150 г» → Claude (structured output) → черновик КБЖУ по продуктам.
// Ключ Claude API живёт только здесь, в секретах Supabase: ANTHROPIC_API_KEY.
// Ничего не пишет в meals: клиент показывает черновик, пользователь правит граммы и сохраняет сам.
//
// Лимиты (день — по поясу из profiles.timezone): владелец (OWNER_USER_ID, иначе MCP_USER_ID) — без лимита,
// остальные — PHOTO_LIMIT фото и TEXT_LIMIT текстов в день. Упал Claude — попытка возвращается.
//
// POST { mode: 'photo', image, mediaType, comment?, lang? } | { mode: 'text', text, lang? }
//   → { estimate, remaining: number | null, model }
// Telegram-бот зовёт так же, но с заголовком x-bot-secret (секрет вебхука из Vault) и userId в теле.
import Anthropic from 'npm:@anthropic-ai/sdk@1.8.0';
import { createClient } from 'npm:@supabase/supabase-js@2.119.0';
import { serve } from '../_shared/sentry.ts';
import { secretMatches } from '../_shared/safe-equal.ts';

const MODEL = Deno.env.get('ANTHROPIC_MODEL') ?? 'claude-haiku-5-5';
// Серверный повтор при отказе классификатора есть у Opus / Sonnet / Fable; у Haiku его нет — параметр не шлём, иначе 400
const FALLBACK = /^claude-(opus|sonnet|fable)-/.test(MODEL)
  ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const }
  : {};
const PHOTO_LIMIT = 2;
const TEXT_LIMIT = 10;
const MAX_IMAGE_B64 = 2_000_000; // ~1,5 МБ; клиент жмёт до 1024 px JPEG, это ~150–300 КБ
const MAX_COMMENT = 300;
const MAX_TEXT = 1000;
const MEDIA_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
type MediaType = (typeof MEDIA_TYPES)[number];
type Lang = 'ru' | 'en' | 'uz' | 'kaa';
const LANG_NAME: Readonly<Record<Lang, string>> = {
  ru: 'по-русски', en: 'in English', uz: "in Uzbek (Latin script)", kaa: 'in Karakalpak (Latin script)',
};

const CORS = {
  'Access-Control-Allow-Origin': '*', // авторизация — Bearer-токеном, не куками
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

const system = (lang: Lang) => `Ты — нутрициолог. По фото еды или описанию оцениваешь калорийность и БЖУ.
Пользователь живёт в Узбекистане: учитывай местную кухню (плов, лагман, самса, манты, шурпа, лепёшка) и типичные порции.

Правила:
- Разбей приём пищи на составляющие (гарнир, мясо, соус, хлеб, напиток). Сложное блюдо (плов, лагман) — одной позицией.
- Граммы — вес в готовом виде, как лежит на тарелке. На фото оценивай по размеру тарелки, приборов, рук.
- Если в описании указан вес — бери его как есть. «Пол лепёшки», «стакан», «тарелка» переводи в граммы по типичной порции.
- Учитывай масло и жир при готовке: жареное и плов калорийнее варёного.
- Комментарий пользователя важнее фото.
- КБЖУ считай для указанных граммов, а не на 100 г. Белки, жиры, углеводы — в граммах.
- Если не уверен в порции — выбери середину правдоподобного диапазона и напиши в notes, что уточнить.
- Если это не еда — is_food = false, items пустой.
- Названия продуктов, title и notes — ${LANG_NAME[lang]}, коротко: «Рис отварной», «Куриная грудка гриль».`;

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['is_food', 'title', 'items', 'confidence', 'notes'],
  properties: {
    is_food: { type: 'boolean' },
    title: { type: 'string', description: 'Короткое название приёма пищи, 1–4 слова' },
    items: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['name', 'grams', 'kcal', 'protein', 'fat', 'carbs'],
        properties: {
          name: { type: 'string' },
          grams: { type: 'number' },
          kcal: { type: 'number' },
          protein: { type: 'number' },
          fat: { type: 'number' },
          carbs: { type: 'number' },
        },
      },
    },
    confidence: { type: 'string', enum: ['low', 'medium', 'high'] },
    notes: { type: 'string', description: 'Что неточно и что стоит уточнить; пусто, если всё ясно' },
  },
} as const;

interface Body {
  readonly mode?: unknown;
  readonly image?: unknown;
  readonly mediaType?: unknown;
  readonly comment?: unknown;
  readonly text?: unknown;
  readonly lang?: unknown;
  /** Только для вызова из Telegram-бота (с x-bot-secret): чей лимит тратить */
  readonly userId?: unknown;
}

/** Дата 'YYYY-MM-DD' в поясе пользователя: лимит обнуляется в его полночь, а не в UTC */
function localDay(timezone: string): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: timezone }).format(new Date());
  } catch {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tashkent' }).format(new Date());
  }
}

serve('estimate-meal', async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  if (req.method !== 'POST') return json(405, { error: 'Только POST', code: 'method' });

  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const apiKey = Deno.env.get('ANTHROPIC_API_KEY');
  if (!url || !serviceKey) return json(500, { error: 'Нет SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY', code: 'config' });
  if (!apiKey) return json(500, { error: 'Не задан секрет ANTHROPIC_API_KEY', code: 'config' });

  // 1. Что прислали
  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  let body: Body;
  try {
    body = await req.json();
  } catch {
    return json(400, { error: 'Тело — JSON', code: 'bad_request' });
  }

  // 2. Кто зовёт. verify_jwt выключен в config.toml (с новыми ключами шлюз его не проверяет) — проверяем сами.
  //    Пользователь приложения — JWT; Telegram-бот — секрет вебхука из Vault + userId привязанного чата.
  let userId: string;
  const botSecret = req.headers.get('x-bot-secret');
  if (botSecret) {
    const { data: secret } = await admin.rpc('app_secret', { p_name: 'telegram_webhook_secret' });
    if (typeof secret !== 'string' || secret.length < 32 || !secretMatches(botSecret, secret)) return json(403, { error: 'Нет доступа', code: 'auth' });
    if (typeof body.userId !== 'string' || !/^[0-9a-f-]{36}$/.test(body.userId)) return json(400, { error: 'Нет userId', code: 'bad_request' });
    userId = body.userId;
  } else {
    const jwt = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '').trim() ?? '';
    if (!jwt) return json(401, { error: 'Нужен вход', code: 'auth' });
    const { data: auth, error: authError } = await admin.auth.getUser(jwt);
    if (authError || !auth.user) return json(401, { error: 'Нужен вход', code: 'auth' });
    userId = auth.user.id;
  }
  const owner = Deno.env.get('OWNER_USER_ID') ?? Deno.env.get('MCP_USER_ID');
  const lang: Lang = body.lang === 'en' || body.lang === 'uz' || body.lang === 'kaa' ? body.lang : 'ru';
  const mode = body.mode === 'text' ? 'text' : 'photo';

  let content: Anthropic.Beta.BetaContentBlockParam[];
  if (mode === 'photo') {
    const { image, mediaType, comment } = body;
    if (typeof image !== 'string' || image.length === 0) return json(400, { error: 'Нет фото', code: 'bad_request' });
    if (image.length > MAX_IMAGE_B64) return json(413, { error: 'Фото слишком большое', code: 'too_large' });
    if (!MEDIA_TYPES.includes(mediaType as MediaType)) return json(400, { error: 'Формат фото: JPEG, PNG или WebP', code: 'bad_request' });
    const note = typeof comment === 'string' ? comment.trim().slice(0, MAX_COMMENT) : '';
    content = [
      { type: 'image', source: { type: 'base64', media_type: mediaType as MediaType, data: image } },
      { type: 'text', text: note ? `Комментарий: ${note}` : 'Оцени, что на фото.' },
    ];
  } else {
    const text = typeof body.text === 'string' ? body.text.trim().slice(0, MAX_TEXT) : '';
    if (text.length < 2) return json(400, { error: 'Опиши, что съел', code: 'bad_request' });
    content = [{ type: 'text', text: `Что съел пользователь: ${text}` }];
  }

  // 3. Лимит: владельцу — без лимита, остальным — по счётчику за день
  const kind = mode === 'photo' ? 'meal_photo' : 'meal_text';
  const limit = userId === owner ? null : mode === 'photo' ? PHOTO_LIMIT : TEXT_LIMIT;
  const { data: profile } = await admin.from('profiles').select('timezone').eq('user_id', userId).maybeSingle();
  const day = localDay(profile?.timezone ?? 'Asia/Tashkent');

  const { data: allowed, error: quotaError } = await admin.rpc('consume_ai_quota', {
    p_user: userId, p_day: day, p_kind: kind, p_limit: limit,
  });
  if (quotaError) {
    console.error('consume_ai_quota', quotaError.message);
    return json(500, { error: 'Не удалось проверить лимит', code: 'quota_check' });
  }
  if (!allowed) return json(429, { error: 'Лимит на сегодня исчерпан', code: 'limit', limit });

  const release = async () => {
    const { error } = await admin.rpc('release_ai_quota', { p_user: userId, p_day: day, p_kind: kind });
    if (error) console.error('release_ai_quota', error.message);
  };
  const remaining = async (): Promise<number | null> => {
    if (limit === null) return null;
    const { data } = await admin.from('ai_usage').select('count').eq('user_id', userId).eq('day', day).eq('kind', kind).maybeSingle();
    return Math.max(0, limit - (data?.count ?? 0));
  };

  // 4. Claude: фото/текст → JSON по схеме
  const client = new Anthropic({ apiKey });
  try {
    const response = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 16000,
      ...FALLBACK,
      system: system(lang),
      output_config: {
        effort: 'medium',
        format: { type: 'json_schema', schema: SCHEMA },
      },
      messages: [{ role: 'user', content }],
    });

    if (response.stop_reason === 'refusal') {
      await release();
      return json(422, { error: 'Claude не стал оценивать это', code: 'refusal' });
    }
    if (response.stop_reason === 'max_tokens') {
      await release();
      return json(502, { error: 'Ответ оборвался — попробуй ещё раз', code: 'truncated' });
    }

    const text = response.content.find((b) => b.type === 'text');
    if (!text || text.type !== 'text') {
      await release();
      return json(502, { error: 'Пустой ответ модели', code: 'empty' });
    }

    const estimate = JSON.parse(text.text);
    // «не еда» — не тратим попытку: человек просто промахнулся фото
    if (estimate?.is_food === false) await release();

    return json(200, { estimate, remaining: await remaining(), model: response.model });
  } catch (e) {
    await release();
    if (e instanceof Anthropic.AuthenticationError) return json(500, { error: 'Неверный ANTHROPIC_API_KEY', code: 'config' });
    if (e instanceof Anthropic.PermissionDeniedError) return json(500, { error: 'Нет доступа к модели или кончился баланс', code: 'billing' });
    if (e instanceof Anthropic.RateLimitError) return json(429, { error: 'Лимит Claude API — подожди минуту', code: 'rate' });
    if (e instanceof Anthropic.APIError) {
      console.error('Claude API', e.status, e.message);
      return json(502, { error: `Claude API ${e.status ?? ''}`, code: 'upstream' });
    }
    console.error('estimate-meal', e);
    return json(500, { error: e instanceof Error ? e.message : String(e), code: 'internal' });
  }
});
