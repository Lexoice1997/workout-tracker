// libs/i18n/src/content.ts — перевод текстов из базы: каталог упражнений, шаблоны программ, названия дней.
// В базе они по-русски (общие для всех). Своё упражнение или день пользователя остаётся как написал — его в словаре нет.
import type * as ContentModule from './content-data';
import type { Pair } from './content-data';
import type { Lang } from './types';

export type ContentData = typeof ContentModule;
/** Переводы для языка; null — русский: текст из базы как есть */
export interface ContentTranslator {
  readonly data: ContentData;
  readonly column: 0 | 1 | 2;
}

const COLUMN = { en: 0, uz: 1, kaa: 2 } as const;
const DAY_RE = /^(.+?) ([A-ZА-Я])(?: \((.+)\))?$/;

/** Для русского ничего не грузим: переводы каталога — отдельный чанк */
export async function loadContent(lang: Lang): Promise<ContentTranslator | null> {
  if (lang === 'ru') return null;
  return { data: await import('./content-data'), column: COLUMN[lang] };
}

function day({ data, column }: ContentTranslator, text: string): string | undefined {
  const pick = (pair: Pair | undefined) => pair?.[column];
  const m = DAY_RE.exec(text);
  const base = m && pick(data.DAY_BASES[m[1] ?? '']);
  if (!m || !base) return undefined;
  const tag = m[3] === undefined ? '' : pick(data.DAY_TAGS[m[3]]);
  if (tag === undefined) return undefined; // пометка своя — не трогаем весь заголовок
  return tag ? `${base} ${m[2]} (${tag})` : `${base} ${m[2]}`;
}

/** Перевести текст из базы. Незнакомое (своё упражнение, переименованный день) — как есть */
export function translateContent(tr: ContentTranslator | null, text: string): string {
  if (tr === null) return text;
  const pick = (pair: Pair | undefined) => pair?.[tr.column];
  const { data } = tr;
  return pick(data.EXERCISES[text]) ?? pick(data.PROGRAMS[text]) ?? pick(data.DAYS[text]) ?? day(tr, text) ?? text;
}
