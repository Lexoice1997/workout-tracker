// supabase/functions/reminders/index.ts — Supabase Edge Function (Deno 2): напоминания в Telegram, раз в час (pg_cron).
// Для каждого привязанного чата смотрим локальный час пользователя (profiles.timezone):
//  • notify_workout_hour — сегодня день тренировки по программе, а тренировки ещё нет → «ещё успеешь»;
//  • notify_food_hour — за день ничего не записано → «запиши еду»; записано, но белка < 90% цели → «добери N г».
// Каждое напоминание — не чаще раза в день (notification_log). Без ИИ: только запросы к своей базе.
// Вызов: POST с заголовком x-cron-secret — секрет reminders_cron_secret из Vault (pg_cron берёт оттуда же).
import { createClient } from 'npm:@supabase/supabase-js@2.119.0';

type Lang = 'ru' | 'en' | 'uz' | 'kaa';
type Kind = 'workout' | 'food';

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
}

Deno.serve(async (req) => {
  const token = Deno.env.get('TELEGRAM_BOT_TOKEN');
  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const appUrl = Deno.env.get('APP_URL'); // необязательно: кнопка «Открыть приложение» под сообщением
  if (!token || !url || !serviceKey) return new Response('not configured', { status: 500 });

  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: cronSecret } = await admin.rpc('app_secret', { p_name: 'reminders_cron_secret' });
  if (typeof cronSecret !== 'string' || cronSecret.length < 32) return new Response('no cron secret in vault', { status: 500 });
  if (req.headers.get('x-cron-secret') !== cronSecret) return new Response('forbidden', { status: 403 });

  const now = new Date();

  // 1. Кому сейчас пора: привязанные чаты + их настройки
  const { data: links, error: linksError } = await admin.from('telegram_links').select('user_id, chat_id, lang');
  if (linksError) return new Response(linksError.message, { status: 500 });
  if (!links?.length) return Response.json({ sent: 0 });

  const ids = links.map((l) => l.user_id);
  const { data: profiles } = await admin
    .from('profiles')
    .select('user_id, timezone, notify_workout, notify_food, notify_workout_hour, notify_food_hour, protein_target_g')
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
    };
    const { date, hour, weekday } = localNow(settings.timezone, now);
    const kinds: Kind[] = [];
    if (settings.workout && hour === settings.workoutHour) kinds.push('workout');
    if (settings.food && hour === settings.foodHour) kinds.push('food');
    if (kinds.length) {
      due.push({ userId: l.user_id, chatId: Number(l.chat_id), lang: langOf(l.lang), date, weekday, kinds, proteinTarget: p?.protein_target_g ?? null });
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
    } catch (e) {
      console.error('reminders', d.userId, e);
    }
  }
  return Response.json({ sent, checked: due.length });
});
