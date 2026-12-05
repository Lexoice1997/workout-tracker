// supabase/functions/reminders/index.ts — Supabase Edge Function (Deno 2): напоминания в Telegram, раз в час (pg_cron).
// Для каждого привязанного чата смотрим локальный час пользователя (profiles.timezone):
//  • notify_workout_hour — сегодня день тренировки по программе, а тренировки ещё нет → «ещё успеешь»;
//  • notify_food_hour — за день ничего не записано → «запиши еду»; записано, но белка < 90% цели → «добери N г».
//  • владельцу (OWNER_USER_ID, иначе MCP_USER_ID) по воскресеньям в 20:00 — сводка: новые пользователи, кто активен.
// Каждое напоминание — не чаще раза в день (notification_log). Без ИИ: только запросы к своей базе.
// Вызов: POST с заголовком x-cron-secret — секрет reminders_cron_secret из Vault (pg_cron берёт оттуда же).
import { createClient } from 'npm:@supabase/supabase-js@2.119.0';
import { serve } from '../_shared/sentry.ts';
import { secretMatches } from '../_shared/safe-equal.ts';
import { adminDigest, isOwner, type DigestActivity } from './admin-digest.ts';

type Lang = 'ru' | 'en' | 'uz' | 'kaa';
type Kind = 'workout' | 'food' | 'weekly' | 'admin';

const T: Readonly<Record<Lang, {
  workout: (day: string) => string;
  foodEmpty: string;
  protein: (grams: number) => string;
  open: string;
}>> = {
  ru: {
    workout: (day) => `💪 Сегодня по программе «${day}» — ещё успеешь сходить в зал.`,
    foodEmpty: '🍽 В дневнике питания сегодня пусто. Запиши, что ел — хватит фото тарелки.',
    protein: (g) => `🥩 До нормы белка осталось ${g} г: творог, курица, яйца или протеин.`,
    open: 'Открыть приложение',
  },
  en: {
    workout: (day) => `💪 Your program has “${day}” today — there’s still time to hit the gym.`,
    foodEmpty: '🍽 Your food diary is empty today. Log what you ate — a plate photo is enough.',
    protein: (g) => `🥩 ${g} g of protein left for today: cottage cheese, chicken, eggs or a shake.`,
    open: 'Open the app',
  },
  uz: {
    workout: (day) => `💪 Bugun dastur boʻyicha «${day}» — zalga borishga hali ulgurasiz.`,
    foodEmpty: '🍽 Bugun ovqatlanish kundaligi boʻsh. Nima yeganingizni yozing — likopcha rasmi kifoya.',
    protein: (g) => `🥩 Oqsil normasigacha ${g} g qoldi: tvorog, tovuq, tuxum yoki protein.`,
    open: 'Ilovani ochish',
  },
  kaa: {
    workout: (day) => `💪 Búgin baǵdarlama boyınsha «${day}» — zalǵa barıwǵa ele úlgeresiz.`,
    foodEmpty: '🍽 Búgin awqatlanıw kúndeligi bos. Ne jegenińizdi jazıń — tarelka súwreti jetkilikli.',
    protein: (g) => `🥩 Belok normasına ${g} g qaldı: tvorog, tawıq, máyek yamasa protein.`,
    open: 'Qosımshanı ashıw',
  },
};

const langOf = (v: unknown): Lang => (v === 'en' || v === 'uz' || v === 'kaa' ? v : 'ru');

/** Локальные дата 'YYYY-MM-DD', час 0–23 и день недели ISO (1 = Пн) в поясе пользователя */
function localNow(timezone: string, now: Date): { date: string; hour: number; weekday: number } {
  const tz = (() => {
    try {
      new Intl.DateTimeFormat('en-CA', { timeZone: timezone });
      return timezone;
    } catch {
      return 'Asia/Tashkent';
    }
  })();
  const date = new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(now);
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', hourCycle: 'h23' }).format(now));
  const weekday = ((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7) + 1;
  return { date, hour, weekday };
}

/** Рекорды и недельные итоги */
const X: Readonly<Record<Lang, {
  prTitle: string;
  prLine: (name: string, kg: string, reps: number, e1rm: string, prev: string) => string;
  weekTitle: string;
  weekWorkouts: (done: number, planned: number, volume: string) => string;
  weekFood: (kcal: string, kcalTarget: string | null, protein: string, proteinTarget: string | null, days: number) => string;
  weekWeight: (kg: string, diff: string | null) => string;
  weekMore: string;
  kg: string;
}>> = {
  ru: {
    prTitle: '🏆 Новый рекорд!',
    prLine: (n, kg, r, e, p) => `${n}: ${kg} кг × ${r} — расчётный максимум ${e} кг (было ${p})`,
    weekTitle: '📊 Итоги недели',
    weekWorkouts: (d, p, v) => `🏋️ Тренировки: ${d}${p ? ` из ${p}` : ''} · поднято ${v} кг`,
    weekFood: (k, kt, pr, pt, days) => `🍽 В среднем ${k}${kt ? ` из ${kt}` : ''} ккал, белок ${pr}${pt ? ` из ${pt}` : ''} г (записано дней: ${days})`,
    weekWeight: (kg, d) => `⚖️ Вес ${kg} кг${d ? ` (${d} за неделю)` : ''}`,
    weekMore: 'Разбор с советами — в приложении: Профиль → Итоги недели.',
    kg: 'кг',
  },
  en: {
    prTitle: '🏆 New record!',
    prLine: (n, kg, r, e, p) => `${n}: ${kg} kg × ${r} — estimated max ${e} kg (was ${p})`,
    weekTitle: '📊 Week in review',
    weekWorkouts: (d, p, v) => `🏋️ Workouts: ${d}${p ? ` of ${p}` : ''} · lifted ${v} kg`,
    weekFood: (k, kt, pr, pt, days) => `🍽 Average ${k}${kt ? ` of ${kt}` : ''} kcal, protein ${pr}${pt ? ` of ${pt}` : ''} g (days logged: ${days})`,
    weekWeight: (kg, d) => `⚖️ Weight ${kg} kg${d ? ` (${d} this week)` : ''}`,
    weekMore: 'Review with tips — in the app: Profile → Weekly report.',
    kg: 'kg',
  },
  uz: {
    prTitle: '🏆 Yangi rekord!',
    prLine: (n, kg, r, e, p) => `${n}: ${kg} kg × ${r} — hisoblangan maksimum ${e} kg (avval ${p})`,
    weekTitle: '📊 Hafta yakuni',
    weekWorkouts: (d, p, v) => `🏋️ Mashgʻulotlar: ${d}${p ? ` / ${p}` : ''} · koʻtarildi ${v} kg`,
    weekFood: (k, kt, pr, pt, days) => `🍽 Oʻrtacha ${k}${kt ? ` / ${kt}` : ''} kkal, oqsil ${pr}${pt ? ` / ${pt}` : ''} g (yozilgan kunlar: ${days})`,
    weekWeight: (kg, d) => `⚖️ Vazn ${kg} kg${d ? ` (hafta davomida ${d})` : ''}`,
    weekMore: 'Maslahatlar bilan tahlil — ilovada: Profil → Hafta yakuni.',
    kg: 'kg',
  },
  kaa: {
    prTitle: '🏆 Jańa rekord!',
    prLine: (n, kg, r, e, p) => `${n}: ${kg} kg × ${r} — esaplanǵan maksimum ${e} kg (aldın ${p})`,
    weekTitle: '📊 Hápte juwmaǵı',
    weekWorkouts: (d, p, v) => `🏋️ Trenirovkalar: ${d}${p ? ` / ${p}` : ''} · kóterildi ${v} kg`,
    weekFood: (k, kt, pr, pt, days) => `🍽 Ortasha ${k}${kt ? ` / ${kt}` : ''} kkal, belok ${pr}${pt ? ` / ${pt}` : ''} g (jazılǵan kúnler: ${days})`,
    weekWeight: (kg, d) => `⚖️ Salmaq ${kg} kg${d ? ` (hápte ishinde ${d})` : ''}`,
    weekMore: 'Másláhátler menen talqılaw — qosımshada: Profil → Hápte juwmaǵı.',
    kg: 'kg',
  },
};

const nf = (lang: Lang, max = 1) =>
  new Intl.NumberFormat(lang === 'en' ? 'en-GB' : lang === 'ru' ? 'ru-RU' : 'uz-Latn-UZ', { maximumFractionDigits: max });

interface LogRow { readonly exercise_id: string; readonly weight_kg: number | string; readonly reps: readonly number[]; readonly weights: readonly (number | string)[] | null }

/** Лучший подход лога по e1RM (Эпли: вес × (1 + повторы / 30)) — как bestE1rm в @tracker/domain */
function bestSet(l: LogRow): { kg: number; reps: number; e1rm: number } | null {
  let best: { kg: number; reps: number; e1rm: number } | null = null;
  l.reps.forEach((r, i) => {
    const kg = Number(l.weights && l.weights.length === l.reps.length ? l.weights[i] : l.weight_kg);
    const e = r > 0 && kg > 0 ? kg * (1 + r / 30) : 0;
    if (e > 0 && (!best || e > best.e1rm)) best = { kg, reps: r, e1rm: e };
  });
  return best;
}

const WEEKLY_HOUR = 20;
const addDays = (d: string, n: number) => new Date(Date.parse(d) + n * 86_400_000).toISOString().slice(0, 10);

/** «Низ A (тяжёлый)» → «Низ A» — пометку в скобках в сообщении не показываем */
const cleanTitle = (s: string) => s.replace(/\s*\([^)]*\)\s*$/, '').trim();

interface Due {
  readonly userId: string;
  readonly chatId: number;
  readonly lang: Lang;
  readonly date: string;
  readonly weekday: number;
  readonly kinds: readonly Kind[];
  readonly proteinTarget: number | null;
  readonly kcalTarget: number | null;
}

serve('reminders', async (req) => {
  const token = Deno.env.get('TELEGRAM_BOT_TOKEN');
  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const appUrl = Deno.env.get('APP_URL'); // необязательно: кнопка «Открыть приложение» под сообщением
  const ownerId = Deno.env.get('OWNER_USER_ID') ?? Deno.env.get('MCP_USER_ID'); // сводка по пользователям — только ему
  if (!token || !url || !serviceKey) return new Response('not configured', { status: 500 });

  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: cronSecret } = await admin.rpc('app_secret', { p_name: 'reminders_cron_secret' });
  if (typeof cronSecret !== 'string' || cronSecret.length < 32) return new Response('no cron secret in vault', { status: 500 });
  if (!secretMatches(req.headers.get('x-cron-secret'), cronSecret)) return new Response('forbidden', { status: 403 });

  const tgSend = async (chatId: number, text: string, lang: Lang): Promise<Response> =>
    fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        ...(appUrl ? { reply_markup: { inline_keyboard: [[{ text: T[lang].open, web_app: { url: appUrl } }]] } } : {}),
      }),
    });

  // 0. Событие из триггера workouts_finished_notify: тренировку завершили — поздравить с рекордами
  const event = await req.json().catch(() => null) as { event?: string; workout_id?: string } | null;
  if (event?.event === 'workout_finished' && typeof event.workout_id === 'string') {
    return Response.json({ sent: await congratulate(event.workout_id) });
  }

  async function congratulate(workoutId: string): Promise<number> {
    const { data: w } = await admin
      .from('workouts')
      .select('user_id, is_deload, set_logs(exercise_id, weight_kg, reps, weights, exercises(name))')
      .eq('id', workoutId)
      .maybeSingle();
    if (!w || w.is_deload) return 0;
    const [{ data: link }, { data: profile }] = await Promise.all([
      admin.from('telegram_links').select('chat_id, lang').eq('user_id', w.user_id).maybeSingle(),
      admin.from('profiles').select('notify_workout').eq('user_id', w.user_id).maybeSingle(),
    ]);
    if (!link || profile?.notify_workout === false) return 0;
    const lang = langOf(link.lang);

    const today = new Map<string, { name: string; kg: number; reps: number; e1rm: number }>();
    for (const l of w.set_logs as unknown as (LogRow & { exercises: { name: string } | null })[]) {
      const b = bestSet(l);
      const cur = today.get(l.exercise_id);
      if (b && (!cur || b.e1rm > cur.e1rm)) today.set(l.exercise_id, { ...b, name: l.exercises?.name ?? '?' });
    }
    if (!today.size) return 0;

    // лучшее раньше — по всем прошлым тренировкам с этими упражнениями
    const { data: earlier } = await admin
      .from('set_logs')
      .select('exercise_id, weight_kg, reps, weights')
      .eq('user_id', w.user_id)
      .in('exercise_id', [...today.keys()])
      .neq('workout_id', workoutId)
      .limit(5000);
    const before = new Map<string, number>();
    for (const l of (earlier ?? []) as LogRow[]) {
      const b = bestSet(l);
      if (b && b.e1rm > (before.get(l.exercise_id) ?? 0)) before.set(l.exercise_id, b.e1rm);
    }

    const f = nf(lang);
    const lines = [...today].flatMap(([id, t]) => {
      const prev = before.get(id);
      // без истории рекорд не объявляем; +0,05 кг — шум округления
      return prev && t.e1rm > prev + 0.05 ? [X[lang].prLine(t.name, f.format(t.kg), t.reps, f.format(t.e1rm), f.format(prev))] : [];
    });
    if (!lines.length) return 0;
    const res = await tgSend(Number(link.chat_id), [X[lang].prTitle, ...lines].join('\n'), lang);
    if (res.status === 403) await admin.from('telegram_links').delete().eq('user_id', w.user_id);
    return res.ok ? 1 : 0;
  }

  const now = new Date();

  // 1. Кому сейчас пора: привязанные чаты + их настройки
  const { data: links, error: linksError } = await admin.from('telegram_links').select('user_id, chat_id, lang');
  if (linksError) return new Response(linksError.message, { status: 500 });
  if (!links?.length) return Response.json({ sent: 0 });

  const ids = links.map((l) => l.user_id);
  const { data: profiles } = await admin
    .from('profiles')
    .select('user_id, timezone, notify_workout, notify_food, notify_workout_hour, notify_food_hour, notify_weekly, protein_target_g, kcal_target')
    .in('user_id', ids);
  const byUser = new Map((profiles ?? []).map((p) => [p.user_id, p]));

  const due: Due[] = [];
  for (const l of links) {
    const p = byUser.get(l.user_id);
    // профиля нет — настройки по умолчанию, как в БД
    const settings = {
      timezone: p?.timezone ?? 'Asia/Tashkent',
      workout: p?.notify_workout ?? true,
      food: p?.notify_food ?? true,
      workoutHour: p?.notify_workout_hour ?? 18,
      foodHour: p?.notify_food_hour ?? 21,
      weekly: p?.notify_weekly ?? true,
    };
    const { date, hour, weekday } = localNow(settings.timezone, now);
    const kinds: Kind[] = [];
    if (settings.workout && hour === settings.workoutHour) kinds.push('workout');
    if (settings.food && hour === settings.foodHour) kinds.push('food');
    if (settings.weekly && weekday === 7 && hour === WEEKLY_HOUR) kinds.push('weekly'); // воскресенье вечером
    // сводка владельцу не зависит от notify_weekly: это не напоминание, а отчёт о приложении
    if (isOwner(l.user_id, ownerId) && weekday === 7 && hour === WEEKLY_HOUR) kinds.push('admin');
    if (kinds.length) {
      due.push({
        userId: l.user_id, chatId: Number(l.chat_id), lang: langOf(l.lang), date, weekday, kinds,
        proteinTarget: p?.protein_target_g ?? null, kcalTarget: p?.kcal_target ?? null,
      });
    }
  }
  if (!due.length) return Response.json({ sent: 0 });

  // 2. Данные дня одним заходом: программы, тренировки и еда за локальные даты
  const dueIds = due.map((d) => d.userId);
  const dates = [...new Set(due.map((d) => d.date))];
  const [programs, workouts, meals] = await Promise.all([
    admin.from('programs').select('user_id, program_days(title, weekday)').eq('is_active', true).in('user_id', dueIds),
    admin.from('workouts').select('user_id, date').in('user_id', dueIds).in('date', dates),
    admin.from('meals').select('user_id, date, protein_g').in('user_id', dueIds).in('date', dates),
  ]);

  const send = async (d: Due, kind: Kind, text: string): Promise<boolean> => {
    // сначала отметка «отправлено»: два параллельных запуска не пришлют дважды
    const { data: logged } = await admin
      .from('notification_log')
      .upsert({ user_id: d.userId, day: d.date, kind }, { onConflict: 'user_id,day,kind', ignoreDuplicates: true })
      .select('user_id');
    if (!logged?.length) return false;

    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: d.chatId,
        text,
        ...(appUrl ? { reply_markup: { inline_keyboard: [[{ text: T[d.lang].open, web_app: { url: appUrl } }]] } } : {}),
      }),
    });
    if (res.status === 403) {
      // пользователь остановил бота — связка больше не нужна
      await admin.from('telegram_links').delete().eq('user_id', d.userId);
      return false;
    }
    if (!res.ok) {
      console.error('sendMessage', d.userId, res.status, await res.text());
      await admin.from('notification_log').delete().eq('user_id', d.userId).eq('day', d.date).eq('kind', kind); // попробуем завтра… или в следующий запуск этого часа
      return false;
    }
    return true;
  };

  /** Итоги недели (Пн–Вс по поясу) из своих данных, без ИИ; нечего сказать — null */
  async function weeklyText(d: Due): Promise<string | null> {
    const from = addDays(d.date, -6); // d.date — воскресенье
    const [wk, ml, bw, pd] = await Promise.all([
      admin.from('workouts').select('id, set_logs(weight_kg, reps, weights)').eq('user_id', d.userId).gte('date', from).lte('date', d.date),
      admin.from('meals').select('date, kcal, protein_g').eq('user_id', d.userId).gte('date', from).lte('date', d.date),
      admin.from('body_metrics').select('date, weight_kg').eq('user_id', d.userId).not('weight_kg', 'is', null).lte('date', d.date).order('date', { ascending: false }).limit(10),
      admin.from('programs').select('program_days(id)').eq('user_id', d.userId).eq('is_active', true).maybeSingle(),
    ]);
    const f = nf(d.lang, 0);
    const f1 = nf(d.lang, 1);
    const x = X[d.lang];
    const lines: string[] = [];

    const done = wk.data?.length ?? 0;
    if (done) {
      const volume = (wk.data ?? []).flatMap((w) => w.set_logs as unknown as LogRow[]).reduce((sum, l) =>
        sum + l.reps.reduce((s2, r, i) => s2 + r * Number(l.weights && l.weights.length === l.reps.length ? l.weights[i] : l.weight_kg), 0), 0);
      lines.push(x.weekWorkouts(done, pd.data?.program_days.length ?? 0, f.format(Math.round(volume))));
    }

    const byDay = new Map<string, { kcal: number; protein: number }>();
    for (const m of ml.data ?? []) {
      const cur = byDay.get(m.date) ?? { kcal: 0, protein: 0 };
      byDay.set(m.date, { kcal: cur.kcal + Number(m.kcal), protein: cur.protein + Number(m.protein_g) });
    }
    if (byDay.size) {
      const days = [...byDay.values()];
      const avg = (k: 'kcal' | 'protein') => days.reduce((s2, x2) => s2 + x2[k], 0) / days.length;
      lines.push(x.weekFood(f.format(avg('kcal')), d.kcalTarget ? f.format(d.kcalTarget) : null,
        f.format(avg('protein')), d.proteinTarget ? f.format(d.proteinTarget) : null, days.length));
    }

    const weights = bw.data ?? [];
    const last = weights[0];
    if (last && last.date >= from) {
      const prev = weights.find((r) => r.date < from);
      const diff = prev ? Math.round((Number(last.weight_kg) - Number(prev.weight_kg)) * 10) / 10 : null;
      lines.push(x.weekWeight(f1.format(Number(last.weight_kg)), diff ? `${diff > 0 ? '+' : '−'}${f1.format(Math.abs(diff))}` : null));
    }

    if (!lines.length) return null; // ни тренировок, ни еды, ни веса — не спамим
    return [x.weekTitle, ...lines, '', x.weekMore].join('\n');
  }

  /** Сводка владельцу: все пользователи и их записи за неделю. Почты не читаем — только id и дату регистрации */
  async function adminText(d: Due): Promise<string> {
    const from = addDays(d.date, -6);
    const users: { id: string; createdAt: string }[] = [];
    for (let page = 1; ; page++) {
      const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
      if (error) throw error;
      users.push(...data.users.map((u) => ({ id: u.id, createdAt: u.created_at })));
      if (data.users.length < 1000) break;
    }
    const tables = [['workouts', 'workout'], ['meals', 'meal'], ['body_metrics', 'body'], ['water_logs', 'water']] as const;
    const rows = await Promise.all(tables.map(([table]) =>
      admin.from(table).select('user_id, date').gte('date', from).lte('date', d.date).limit(10000)));
    const activity: DigestActivity[] = rows.flatMap((r, i) =>
      (r.data ?? []).map((x) => ({ userId: x.user_id, kind: tables[i][1], date: x.date })));
    return adminDigest({
      ownerId: d.userId, users, activity, telegramUserIds: new Set((links ?? []).map((l) => l.user_id)), from, to: d.date,
    });
  }

  let sent = 0;
  for (const d of due) {
    try {
      if (d.kinds.includes('workout')) {
        const day = (programs.data ?? [])
          .find((p) => p.user_id === d.userId)
          ?.program_days.find((pd) => pd.weekday === d.weekday);
        const trained = (workouts.data ?? []).some((w) => w.user_id === d.userId && w.date === d.date);
        if (day && !trained && (await send(d, 'workout', T[d.lang].workout(cleanTitle(day.title))))) sent++;
      }
      if (d.kinds.includes('food')) {
        const today = (meals.data ?? []).filter((m) => m.user_id === d.userId && m.date === d.date);
        const protein = today.reduce((s, m) => s + Number(m.protein_g), 0);
        let text: string | null = null;
        if (today.length === 0) text = T[d.lang].foodEmpty;
        else if (d.proteinTarget && protein < d.proteinTarget * 0.9) text = T[d.lang].protein(Math.ceil(d.proteinTarget - protein));
        if (text && (await send(d, 'food', text))) sent++;
      }
      if (d.kinds.includes('weekly')) {
        const text = await weeklyText(d);
        if (text && (await send(d, 'weekly', text))) sent++;
      }
      if (d.kinds.includes('admin') && (await send(d, 'admin', await adminText(d)))) sent++;
    } catch (e) {
      console.error('reminders', d.userId, e);
    }
  }
  return Response.json({ sent, checked: due.length });
});
