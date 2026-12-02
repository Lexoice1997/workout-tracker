// apps/web/src/shared/i18n/content.ts — перевод текстов из базы: каталог упражнений, шаблоны программ, названия дней.
// В базе они по-русски (общие для всех). Переводим при чтении в мапперах; своё упражнение или день пользователя
// остаётся как написал — его в словаре нет.
import { lang } from './i18n';

type Pair = readonly [en: string, uz: string];

/** Упражнения общего каталога (exercises.user_id is null) */
const EXERCISES: Readonly<Record<string, Pair>> = {
  'Бабочка (пек-дек)': ['Pec deck fly', 'Pek-dek (kapalak)'],
  'Болгарские выпады': ['Bulgarian split squat', 'Bolgarcha hamla'],
  'Выпады с гантелями': ['Dumbbell lunges', 'Gantel bilan hamla'],
  'Гиперэкстензия с весом': ['Weighted back extension', 'Ogʻirlik bilan giperekstenziya'],
  'Гоблет-присед': ['Goblet squat', 'Goblet oʻtirib-turish'],
  'Жим в тренажёре на грудь': ['Machine chest press', 'Trenajyorda koʻkrakdan itarish'],
  'Жим гантелей лёжа': ['Dumbbell bench press', 'Gantelni yotib itarish'],
  'Жим гантелей на наклонной 30°': ['Incline dumbbell press 30°', 'Qiya skameykada gantel itarish 30°'],
  'Жим гантелей сидя': ['Seated dumbbell press', 'Gantelni oʻtirib tepaga itarish'],
  'Жим ногами': ['Leg press', 'Oyoq bilan itarish'],
  'Жим штанги лёжа': ['Barbell bench press', 'Shtangani yotib itarish'],
  'Жим штанги стоя': ['Overhead press', 'Shtangani tik turib tepaga itarish'],
  'Кроссовер в блоке': ['Cable crossover', 'Blokda krossover'],
  'Махи гантелями в стороны': ['Dumbbell lateral raise', 'Gantelni yonga koʻtarish'],
  'Молотки с гантелями': ['Hammer curl', 'Gantel bilan bolgʻa bukish'],
  'Обратная бабочка': ['Reverse pec deck', 'Teskari pek-dek'],
  'Отжимания': ['Push-ups', 'Yerdan qoʻlda koʻtarilish'],
  'Отжимания на брусьях': ['Dips', 'Brusyada koʻtarilish'],
  'Подтягивания': ['Pull-ups', 'Turnikda tortilish'],
  'Подъём гантелей на бицепс': ['Dumbbell biceps curl', 'Gantelni bitsepsga koʻtarish'],
  'Подъём штанги на бицепс': ['Barbell curl', 'Shtangani bitsepsga koʻtarish'],
  'Подъёмы на носки стоя': ['Standing calf raise', 'Tik turib oyoq uchiga koʻtarilish'],
  'Подъёмы ног в висе': ['Hanging leg raise', 'Osilib oyoq koʻtarish'],
  'Присед со штангой': ['Barbell back squat', 'Shtanga bilan oʻtirib-turish'],
  'Разведения гантелей лёжа': ['Dumbbell fly', 'Gantelni yotib yonga yoyish'],
  'Разгибания ног': ['Leg extension', 'Oyoqni yozish'],
  'Ролик или планка': ['Ab wheel or plank', 'Rolik yoki planka'],
  'Румынская тяга с гантелями': ['Dumbbell Romanian deadlift', 'Gantel bilan rumincha tortish'],
  'Румынская тяга со штангой': ['Romanian deadlift', 'Shtanga bilan rumincha tortish'],
  'Сгибания ног лёжа': ['Lying leg curl', 'Yotib oyoqni bukish'],
  'Сгибания ног сидя': ['Seated leg curl', 'Oʻtirib oyoqni bukish'],
  'Скотт EZ': ['EZ-bar preacher curl', 'Skott skameykasida EZ-shtanga'],
  'Скручивания на наклонной скамье': ['Decline crunch', 'Qiya skameykada buralish'],
  'Становая тяга': ['Deadlift', 'Shtangani yerdan tortish'],
  'Трицепс в блоке, канат': ['Rope triceps pushdown', 'Blokda tritseps, arqon'],
  'Тяга верхнего блока к груди': ['Lat pulldown', 'Yuqori blokni koʻkrakka tortish'],
  'Тяга верхнего блока узким': ['Close-grip lat pulldown', 'Yuqori blokni tor ushlab tortish'],
  'Тяга гантели в наклоне': ['One-arm dumbbell row', 'Egilib gantel tortish'],
  'Тяга горизонтального блока': ['Seated cable row', 'Gorizontal blokni tortish'],
  'Тяга каната к лицу': ['Face pull', 'Arqonni yuzga tortish'],
  'Тяга одной рукой в тренажёре': ['Single-arm machine row', 'Trenajyorda bir qoʻl bilan tortish'],
  'Тяга с упором грудью': ['Chest-supported row', 'Koʻkrakni tirab tortish'],
  'Тяга штанги в наклоне': ['Bent-over barbell row', 'Egilib shtanga tortish'],
};

/** Шаблоны программ: название и описание (они же — название программы, созданной из шаблона) */
const PROGRAMS: Readonly<Record<string, Pair>> = {
  'Всё тело — 2 дня': ['Full body — 2 days', 'Butun tana — 2 kun'],
  'Две тренировки на всё тело в неделю — когда времени мало, а прогресс нужен.': [
    'Two full-body workouts a week — for when time is short but you still want progress.',
    'Haftasiga butun tana uchun ikki mashgʻulot — vaqt kam, lekin natija kerak boʻlsa.',
  ],
  'Всё тело — 3 дня': ['Full body — 3 days', 'Butun tana — 3 kun'],
  'Всё тело за тренировку, 3 раза в неделю. Базовые упражнения со штангой и тренажёры — лучший старт на первый год.': [
    'The whole body every session, 3 times a week. Barbell basics plus machines — the best start for your first year.',
    'Har mashgʻulotda butun tana, haftasiga 3 marta. Shtanga bilan asosiy mashqlar va trenajyorlar — birinchi yil uchun eng yaxshi boshlanish.',
  ],
  'Дома с гантелями — 3 дня': ['Home with dumbbells — 3 days', 'Uyda gantellar bilan — 3 kun'],
  'Гантели и свой вес, 3 раза в неделю. Нужны разборные гантели и скамья — можно и на полу.': [
    'Dumbbells and bodyweight, 3 times a week. You need adjustable dumbbells and a bench — the floor works too.',
    'Gantellar va oʻz vazningiz, haftasiga 3 marta. Yigʻma gantellar va skameyka kerak — polda ham boʻladi.',
  ],
  'Жим / тяга / ноги — 3 дня': ['Push / pull / legs — 3 days', 'Itarish / tortish / oyoqlar — 3 kun'],
  'Жимы, тяги и ноги в разные дни. Каждая мышца раз в неделю, но большим объёмом.': [
    'Pushes, pulls and legs on separate days. Each muscle once a week, but with high volume.',
    'Itarish, tortish va oyoqlar alohida kunlarda. Har bir mushak haftada bir marta, lekin katta hajmda.',
  ],
  'Верх / низ — 4 дня': ['Upper / lower — 4 days', 'Yuqori / pastki — 4 kun'],
  'Верх и низ по два раза в неделю: один день тяжёлый, другой объёмный. Для тех, кто тренируется больше года.': [
    'Upper and lower body twice a week each: one heavy day, one volume day. For those who have trained for over a year.',
    'Yuqori va pastki tana haftasiga ikki martadan: bir kun ogʻir, bir kun hajmli. Bir yildan ortiq shugʻullanayotganlar uchun.',
  ],
  'Верх / низ + руки — 5 дней': ['Upper / lower + arms — 5 days', 'Yuqori / pastki + qoʻllar — 5 kun'],
  'Для опытных: верх и низ по два раза, пятый день — руки и плечи.': [
    'For experienced lifters: upper and lower twice each, the fifth day is arms and shoulders.',
    'Tajribalilar uchun: yuqori va pastki ikki martadan, beshinchi kun — qoʻllar va yelkalar.',
  ],
};

/** Дни шаблонов целиком… */
const DAYS: Readonly<Record<string, Pair>> = {
  'Жим': ['Push', 'Itarish'],
  'Тяга': ['Pull', 'Tortish'],
  'Ноги': ['Legs', 'Oyoqlar'],
  'Руки и плечи': ['Arms & shoulders', 'Qoʻllar va yelkalar'],
};
/** …и по частям: «Низ A (тяжёлый)» = основа + буква + пометка */
const DAY_BASES: Readonly<Record<string, Pair>> = {
  'Всё тело': ['Full body', 'Butun tana'],
  'Дом': ['Home', 'Uy'],
  'Низ': ['Lower', 'Pastki'],
  'Верх': ['Upper', 'Yuqori'],
};
const DAY_TAGS: Readonly<Record<string, Pair>> = {
  'тяжёлый': ['heavy', 'ogʻir'],
  'объём': ['volume', 'hajm'],
};
const DAY_RE = /^(.+?) ([A-ZА-Я])(?: \((.+)\))?$/;

const pick = (pair: Pair | undefined): string | undefined => (pair ? pair[lang === 'en' ? 0 : 1] : undefined);

function day(text: string): string | undefined {
  const m = DAY_RE.exec(text);
  const base = m && pick(DAY_BASES[m[1] ?? '']);
  if (!m || !base) return undefined;
  const tag = m[3] === undefined ? '' : pick(DAY_TAGS[m[3]]);
  if (tag === undefined) return undefined; // пометка своя — не трогаем весь заголовок
  return tag ? `${base} ${m[2]} (${tag})` : `${base} ${m[2]}`;
}

/**
 * Перевести текст из базы: упражнение каталога, шаблон, день шаблона.
 * Незнакомое (своё упражнение, переименованный день) — как есть.
 */
export function tc(text: string): string;
export function tc(text: string | null): string | null;
export function tc(text: string | null): string | null {
  if (text === null || lang === 'ru') return text;
  return pick(EXERCISES[text]) ?? pick(PROGRAMS[text]) ?? pick(DAYS[text]) ?? day(text) ?? text;
}
