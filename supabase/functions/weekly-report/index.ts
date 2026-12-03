// supabase/functions/weekly-report/index.ts — Supabase Edge Function (Deno 2)
// Недельный отчёт: цифры недели (WeeklyFacts из @tracker/domain) считает приложение, Claude пишет по ним
// короткий разбор «что хорошо / что подтянуть / план». Один отчёт на неделю на пользователя — для всех.
// Повторный вызов отдаёт готовый отчёт из weekly_reports и не тратит API.
//
// POST { weekStart: 'YYYY-MM-DD' (понедельник), facts, lang? }  → { status: 'ready', report } | { status: 'pending' }
import Anthropic from 'npm:@anthropic-ai/sdk@1.8.0';
import { createClient } from 'npm:@supabase/supabase-js@2.119.0';
import { serve } from '../_shared/sentry.ts';

const MODEL = Deno.env.get('ANTHROPIC_MODEL') ?? 'claude-haiku-5-5';
// Серверный повтор при отказе классификатора есть у Opus / Sonnet / Fable; у Haiku его нет — параметр не шлём, иначе 400
const FALLBACK = /^claude-(opus|sonnet|fable)-/.test(MODEL)
  ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const }
  : {};
const MAX_FACTS = 8_000;          // символов JSON: цифр недели больше не бывает
const WEEKS_BACK = 5;             // отчёт можно попросить максимум за 5 недель назад
const PENDING_TTL_MS = 2 * 60_000; // зависший «в работе» дольше 2 минут — пробуем снова
type Lang = 'ru' | 'en' | 'uz' | 'kaa';
const LANG_NAME: Readonly<Record<Lang, string>> = {
  ru: 'по-русски', en: 'in English', uz: 'in Uzbek (Latin script)', kaa: 'in Karakalpak (Latin script)',
};

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

const system = (lang: Lang) => `Ты — персональный тренер и нутрициолог. Пишешь короткий разбор недели по цифрам из приложения.

Правила:
- Опирайся ТОЛЬКО на переданные цифры. Не придумывай упражнения, рекорды и вес, которых нет в данных.
- null — данных нет. Не ругай за пустое питание, если daysLogged = 0: просто предложи записывать еду.
- good — что получилось (2–3 пункта), improve — что подтянуть (1–3 пункта), plan — конкретные шаги на следующую неделю (2–3 пункта).
- Каждый пункт — одно предложение до 120 символов, с цифрой где можно: «Белок 120 из 150 г — добавь творог на перекус».
- Цель пользователя (goal): muscle — набор мышц, strength — сила, lean — сушка, fit — форма; null — не задана. Советы — под цель.
- training.deload = true — неделя разгрузки: снижение объёма нормально, не ругай за него.
- Тон — дружелюбный и прямой, на «ты», без воды, без медицинских диагнозов.
- summary — одна фраза-итог недели.
- Пиши ${LANG_NAME[lang]}.`;

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['summary', 'good', 'improve', 'plan'],
  properties: {
    summary: { type: 'string' },
    good: { type: 'array', items: { type: 'string' } },
    improve: { type: 'array', items: { type: 'string' } },
    plan: { type: 'array', items: { type: 'string' } },
  },
} as const;

const DAY_MS = 86_400_000;
const isoWeekday = (d: string) => ((new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7) + 1;
const mondayOf = (d: string) => new Date(Date.parse(d) - (isoWeekday(d) - 1) * DAY_MS).toISOString().slice(0, 10);

function localDay(timezone: string): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: timezone }).format(new Date());
  } catch {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tashkent' }).format(new Date());
  }
}

interface Body {
  readonly weekStart?: unknown;
  readonly facts?: unknown;
  readonly lang?: unknown;
}

serve('weekly-report', async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  if (req.method !== 'POST') return json(405, { error: 'Только POST', code: 'method' });

  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const apiKey = Deno.env.get('ANTHROPIC_API_KEY');
  if (!url || !serviceKey || !apiKey) return json(500, { error: 'Функция не настроена', code: 'config' });

  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const jwt = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '').trim() ?? '';
  if (!jwt) return json(401, { error: 'Нужен вход', code: 'auth' });
  const { data: auth, error: authError } = await admin.auth.getUser(jwt);
  if (authError || !auth.user) return json(401, { error: 'Нужен вход', code: 'auth' });
  const userId = auth.user.id;

  let body: Body;
  try {
    body = await req.json();
  } catch {
    return json(400, { error: 'Тело — JSON', code: 'bad_request' });
  }
  const lang: Lang = body.lang === 'en' || body.lang === 'uz' || body.lang === 'kaa' ? body.lang : 'ru';
  const weekStart = typeof body.weekStart === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.weekStart) ? body.weekStart : null;
  if (!weekStart || isoWeekday(weekStart) !== 1) return json(400, { error: 'weekStart — понедельник YYYY-MM-DD', code: 'bad_request' });
  if (typeof body.facts !== 'object' || body.facts === null || Array.isArray(body.facts)) {
    return json(400, { error: 'Нет цифр недели', code: 'bad_request' });
  }
  const factsJson = JSON.stringify(body.facts);
  if (factsJson.length > MAX_FACTS) return json(413, { error: 'Слишком много данных', code: 'too_large' });

  // неделя — не будущая и не древняя: иначе можно было бы наплодить отчётов за любые даты
  const { data: profile } = await admin.from('profiles').select('timezone').eq('user_id', userId).maybeSingle();
  const thisMonday = mondayOf(localDay(profile?.timezone ?? 'Asia/Tashkent'));
  const oldest = new Date(Date.parse(thisMonday) - WEEKS_BACK * 7 * DAY_MS).toISOString().slice(0, 10);
  if (weekStart > thisMonday || weekStart < oldest) return json(400, { error: 'Отчёт доступен за последние недели', code: 'bad_week' });

  // 1. Уже есть? Готовый — отдаём; «в работе» недавно — просим подождать; упавший или зависший — забираем себе
  const { data: existing } = await admin
    .from('weekly_reports')
    .select('id, week_start, status, facts, body, lang, created_at, updated_at')
    .eq('user_id', userId)
    .eq('week_start', weekStart)
    .maybeSingle();

  if (existing?.status === 'ready') return json(200, { status: 'ready', report: existing });
  if (existing?.status === 'pending' && Date.now() - Date.parse(existing.updated_at) < PENDING_TTL_MS) {
    return json(202, { status: 'pending' });
  }

  let rowId: string;
  if (existing) {
    // забираем строку только если её статус не поменялся с момента чтения — два параллельных вызова не пойдут оба в API
    const { data: claimed } = await admin
      .from('weekly_reports')
      .update({ status: 'pending', facts: body.facts, lang })
      .eq('id', existing.id)
      .eq('updated_at', existing.updated_at)
      .select('id')
      .maybeSingle();
    if (!claimed) return json(202, { status: 'pending' });
    rowId = claimed.id;
  } else {
    const { data: inserted, error } = await admin
      .from('weekly_reports')
      .insert({ user_id: userId, week_start: weekStart, status: 'pending', facts: body.facts, lang })
      .select('id')
      .maybeSingle();
    if (error || !inserted) return json(202, { status: 'pending' }); // параллельный вызов успел первым (unique)
    rowId = inserted.id;
  }

  const fail = async () => {
    await admin.from('weekly_reports').update({ status: 'failed' }).eq('id', rowId);
  };

  // 2. Claude: цифры → разбор по схеме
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
      messages: [{ role: 'user', content: `Цифры недели:\n${factsJson}` }],
    });

    const text = response.content.find((b) => b.type === 'text');
    if (response.stop_reason !== 'end_turn' || !text || text.type !== 'text') {
      await fail();
      return json(502, { error: 'Не получилось составить отчёт — попробуй позже', code: response.stop_reason ?? 'empty' });
    }

    const report = JSON.parse(text.text);
    const { data: saved, error } = await admin
      .from('weekly_reports')
      .update({ status: 'ready', body: report, model: response.model })
      .eq('id', rowId)
      .select('id, week_start, status, facts, body, lang, created_at, updated_at')
      .single();
    if (error) throw new Error(error.message);
    return json(200, { status: 'ready', report: saved });
  } catch (e) {
    await fail();
    if (e instanceof Anthropic.RateLimitError) return json(429, { error: 'Лимит Claude API — попробуй через минуту', code: 'rate' });
    if (e instanceof Anthropic.APIError) {
      console.error('Claude API', e.status, e.message);
      return json(502, { error: 'Claude API недоступен — попробуй позже', code: 'upstream' });
    }
    console.error('weekly-report', e);
    return json(500, { error: 'Не получилось составить отчёт', code: 'internal' });
  }
});
