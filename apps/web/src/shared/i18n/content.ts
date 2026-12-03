// apps/web/src/shared/i18n/content.ts — перевод текстов из базы: каталог упражнений, шаблоны программ, названия дней.
// В базе они по-русски (общие для всех). Переводим при чтении в мапперах; своё упражнение или день пользователя
// остаётся как написал — его в словаре нет.
import type * as ContentModule from './content-data';
import type { Pair } from './content-data';
import type { Lang } from './types';

type ContentData = typeof ContentModule;

const DAY_RE = /^(.+?) ([A-ZА-Я])(?: \((.+)\))?$/;

const COLUMN = { en: 0, uz: 1, kaa: 2 } as const;
let data: ContentData | null = null; // null — русский (или ещё не загружено): текст как есть
let column: 0 | 1 | 2 = 0;
const pick = (pair: Pair | undefined): string | undefined => pair?.[column];

/** Вместе со словарём (loadLanguage): для русского ничего не грузим */
export async function loadContent(lang: Lang): Promise<void> {
  if (lang === 'ru') return;
  data = await import('./content-data');
  column = COLUMN[lang];
}

function day(d: ContentData, text: string): string | undefined {
  const m = DAY_RE.exec(text);
  const base = m && pick(d.DAY_BASES[m[1] ?? '']);
  if (!m || !base) return undefined;
  const tag = m[3] === undefined ? '' : pick(d.DAY_TAGS[m[3]]);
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
  if (text === null || data === null) return text;
  return pick(data.EXERCISES[text]) ?? pick(data.PROGRAMS[text]) ?? pick(data.DAYS[text]) ?? day(data, text) ?? text;
}
