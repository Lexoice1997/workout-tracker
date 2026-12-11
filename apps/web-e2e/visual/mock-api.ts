// apps/web-e2e/visual/mock-api.ts — заглушки Supabase для скриншот-тестов: вход, программа, история, еда.
// Живой бэкенд не нужен: всё, что уходит на *.supabase.co, отвечаем отсюда. Данные — правдоподобные, но выдуманные.
import type { BrowserContext, Page } from '@playwright/test';

/** Фиксированный «сейчас»: четверг, Ташкент. От него считаются «сегодня», недели и подписи дат */
export const NOW = new Date('2026-12-03T10:00:00+05:00');
const TODAY = '2026-12-03';
const PROJECT = 'msecftduxfzbtgihsyem';

const user = {
  id: '00000000-0000-0000-0000-000000000001', aud: 'authenticated', role: 'authenticated', email: 'demo@example.com',
  app_metadata: {}, user_metadata: {}, created_at: '2026-10-01T00:00:00Z',
};

function session() {
  const exp = Math.floor(NOW.getTime() / 1000) + 10 * 365 * 86400; // часы в браузере подменены — протухать не должно
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const jwt = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: user.id, exp, role: 'authenticated', aud: 'authenticated' })}.sig`;
  return { access_token: jwt, refresh_token: 'r', token_type: 'bearer', expires_in: 86400, expires_at: exp, user };
}

type Eq = 'barbell' | 'dumbbell' | 'machine' | 'cable' | 'bodyweight';
const CATALOG: readonly (readonly [id: string, name: string, eq: Eq, step: number | null, slug: string | null])[] = [
  ['bench', 'Жим штанги лёжа', 'barbell', 2.5, 'barbell-bench-press'],
  ['incl', 'Жим гантелей на наклонной 30°', 'dumbbell', 2, 'incline-dumbbell-press'],
  ['fly', 'Бабочка (пек-дек)', 'machine', 5, 'pec-deck'],
  ['row', 'Тяга штанги в наклоне', 'barbell', 2.5, 'barbell-row'],
  ['pull', 'Подтягивания', 'bodyweight', null, 'pull-up'],
  ['squat', 'Присед со штангой', 'barbell', 2.5, 'barbell-squat'],
  ['my', 'Гакк-присед', 'machine', 5, null],
];
const ex = (id: string) => CATALOG.find((c) => c[0] === id) ?? CATALOG[0];

const slot = (id: string, exId: string, sort: number, main: boolean, startKg: number) => {
  const c = ex(exId);
  return {
    id, day_id: 'd1', exercise_id: exId, sets: 3, rep_min: 8, rep_max: 12, step_kg: null, start_kg: startKg, is_main: main,
    sort, rest_sec: null, exercises: { name: c[1], default_step_kg: c[3], equipment: c[2] },
  };
};
const SLOTS = [slot('s1', 'bench', 1, true, 80), slot('s2', 'incl', 2, false, 26), slot('s3', 'fly', 3, false, 45)];

const PROGRAM = {
  id: 'p1', title: 'Верх / Низ', cycle_start: '2026-11-02', deload_every: 6,
  program_days: [
    { id: 'd1', code: 'A', title: 'Верх A', weekday: 4, sort: 1, program_exercises: SLOTS },
    { id: 'd2', code: 'B', title: 'Низ', weekday: 6, sort: 2, program_exercises: [] },
  ],
};

const log = (id: string, w: string, exId: string, sort: number, kg: number, reps: number[]) => ({
  id, workout_id: w, program_exercise_id: `s${sort}`, exercise_id: exId, rep_min: 8, rep_max: 12, weight_kg: kg, reps, weights: null,
  exercises: { name: ex(exId)[1] }, program_exercises: { sort },
});
const workout = (id: string, date: string, logs: ReturnType<typeof log>[]) => ({
  id, day_id: 'd1', day_title: 'Верх A', date, is_deload: false, cardio_min: null, note: null, finished_at: `${date}T15:00:00Z`, set_logs: logs,
});
const HISTORY = [
  workout('w3', '2026-11-26', [log('a', 'w3', 'bench', 1, 77.5, [10, 9, 8]), log('b', 'w3', 'incl', 2, 24, [12, 11, 10]), log('c', 'w3', 'fly', 3, 45, [12, 12, 11])]),
  workout('w2', '2026-11-19', [log('d', 'w2', 'bench', 1, 75, [10, 10, 9]), log('e', 'w2', 'incl', 2, 24, [11, 10, 10])]),
  workout('w1', '2026-11-12', [log('g', 'w1', 'bench', 1, 72.5, [12, 10, 10]), log('h', 'w1', 'squat', 1, 100, [8, 8, 6])]),
];

/** Объём по мышцам на экране прогресса: логи истории с мышцами упражнений */
const MUSCLE_OF: Readonly<Record<string, readonly [string, readonly string[]]>> = {
  bench: ['chest', ['triceps', 'shoulders']], incl: ['chest', ['shoulders', 'triceps']], fly: ['chest', []],
  row: ['back', ['biceps']], pull: ['back', ['biceps']], squat: ['quads', ['glutes', 'hamstrings']],
};
const MUSCLE_LOGS = HISTORY.flatMap((w) => w.set_logs.map((l) => {
  const [muscle, secondary] = MUSCLE_OF[l.exercise_id] ?? [null, []];
  return { reps: l.reps, workouts: { date: w.date, is_deload: false }, exercises: { muscle, secondary_muscles: secondary } };
}));

const MEALS = [
  { id: 'm1', date: TODAY, slot: 'breakfast', title: 'Овсянка с бананом', items: [{ name: 'Овсянка', grams: 250, kcal: 310, protein: 11, fat: 6, carbs: 52 }], kcal: 410, protein_g: 14, fat_g: 7, carbs_g: 72, source: 'manual', note: null, created_at: `${TODAY}T03:10:00Z` },
  { id: 'm2', date: TODAY, slot: 'lunch', title: 'Плов', items: [{ name: 'Плов', grams: 350, kcal: 690, protein: 24, fat: 30, carbs: 80 }], kcal: 690, protein_g: 24, fat_g: 30, carbs_g: 80, source: 'photo', note: null, created_at: `${TODAY}T08:20:00Z` },
];

/** Сводка «7 дней» на экране питания: прошлые дни недели (сегодняшний — из MEALS) */
const WEEK_MEALS = ([
  ['2026-11-27', 2480, 150, 80, 280], ['2026-11-28', 2950, 120, 120, 330], ['2026-11-30', 2350, 160, 70, 260],
  ['2026-12-01', 2550, 140, 85, 290], ['2026-12-02', 1900, 110, 60, 230],
] as const).map(([date, kcal, protein_g, fat_g, carbs_g]) => ({ date, kcal, protein_g, fat_g, carbs_g }));

const PROFILE = {
  display_name: 'Азамат', kcal_target: 2500, protein_target_g: 150, rest_default_sec: 120, rest_vibrate: true,
  notify_workout: false, notify_food: false, notify_workout_hour: 18, notify_food_hour: 21, notify_weekly: false, track_water: true,
};

function respond(url: string, single: boolean): unknown {
  const path = new URL(url).pathname;
  if (path.startsWith('/auth/v1/user')) return user;
  if (!path.startsWith('/rest/v1/')) return single ? null : [];
  const table = path.slice('/rest/v1/'.length);
  switch (table) {
    case 'profiles': return single || url.includes('rest_default_sec') || url.includes('display_name') ? PROFILE : [PROFILE];
    // is_active=eq.false — «Мои программы»: пусто, чтобы эталоны экрана программы не поменялись
    case 'programs': return url.includes('is_active=eq.true') ? PROGRAM : [];
    case 'program_exercises': return SLOTS;
    case 'exercises':
      return url.includes('media_slug')
        ? CATALOG.filter((c) => c[4]).map((c) => ({ id: c[0], media_slug: c[4] }))
        : CATALOG.map((c) => ({ id: c[0], name: c[1], equipment: c[2], default_step_kg: c[3], muscle: null }));
    case 'workouts':
      if (url.includes('select=date')) return HISTORY.map((w) => ({ date: w.date }));
      // тренировки на сегодня ещё нет: maybeSingle ждёт пустой массив (а не историю — иначе «multiple rows»)
      if (single || url.includes('date=eq.')) return single ? null : [];
      return HISTORY;
    // macrosBetween() — единственный запрос еды с белком в select и диапазоном дат
    case 'meals': return url.includes('protein_g') && url.includes('date=gte.') ? WEEK_MEALS : MEALS;
    // только объём по мышцам: логи целей и упражнений оставляем пустыми, как было в эталонах
    case 'set_logs': return url.includes('secondary_muscles') ? MUSCLE_LOGS : [];
    default: return single ? null : [];
  }
}

/** Вход, тема, язык и все ответы API — до первой загрузки страницы */
export async function mockApp(ctx: BrowserContext, theme: 'light' | 'dark'): Promise<void> {
  await ctx.addInitScript(([key, value, t]) => {
    localStorage.setItem(key, value);
    localStorage.setItem('theme', t);
    localStorage.setItem('lang', 'ru');
  }, [`sb-${PROJECT}-auth-token`, JSON.stringify(session()), theme] as const);
  await ctx.route(`https://${PROJECT}.supabase.co/**`, (route) => {
    const req = route.request();
    const single = (req.headers()['accept'] ?? '').includes('vnd.pgrst.object');
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(respond(req.url(), single)) });
  });
}

/** Дождаться миниатюр и шрифтов: они догружаются после разметки — без них снимок «мигает» */
export async function settle(page: Page): Promise<void> {
  await page.waitForFunction(() => Array.from(document.images).every((i) => i.complete));
  await page.evaluate(() => document.fonts.ready);
}
