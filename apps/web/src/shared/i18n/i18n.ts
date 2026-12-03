// apps/web/src/shared/i18n/i18n.ts — язык интерфейса: русский, английский, узбекский, каракалпакский.
// Язык выбирается один раз при загрузке и не меняется без перезагрузки: поэтому t() — простая функция, без сигналов.
// ВАЖНО: не звать t() на верхнем уровне модуля — словарь en/uz подгружается в main.ts уже после импорта модулей.
// В константах держать ключи (TKey), переводить при показе.
import type { ru } from './locales/ru'; // только тип: сам словарь — отдельным чанком, как остальные
import { loadContent } from './content';
import type { Lang, Params, Paths, Plural, Translation } from './types';

export type { Lang, Params, Plural, Translation } from './types';
export type Dictionary = Translation<typeof ru>;
export type TKey = Paths<typeof ru>;

const KEY = 'lang';
export const LANGS: readonly Lang[] = ['ru', 'en', 'uz', 'kaa'];
/** Название языка на нём самом — для переключателя */
export const LANG_NAMES: Readonly<Record<Lang, string>> = { ru: 'Русский', en: 'English', uz: 'Oʻzbekcha', kaa: 'Qaraqalpaqsha' };
// Каракалпакского в Intl нет: числа и месяцы — как в узбекском (названия месяцев те же), дни недели подменяет dateFormat()
const LOCALES: Readonly<Record<Lang, string>> = { ru: 'ru-RU', en: 'en-GB', uz: 'uz-Latn-UZ', kaa: 'uz-Latn-UZ' };

/** Сохранённый выбор; без выбора — русский (у нынешних пользователей телефон часто на английском, а привыкли к русскому) */
function detect(): Lang {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'ru' || saved === 'en' || saved === 'uz' || saved === 'kaa') return saved;
  } catch {
    /* хранилище недоступно — по умолчанию */
  }
  return 'ru';
}

export const lang: Lang = detect();
/** Для Intl: даты, числа, дни недели */
export const LOCALE = LOCALES[lang];

// до loadLanguage() пусто: t() вернёт ключ (так и задумано — t() не зовут до старта Angular)
let dict = {} as Dictionary;
const plurals = new Intl.PluralRules(LOCALE);

/** main.ts: до старта Angular подгрузить словарь и выставить <html lang>. Все языки — отдельные чанки: никто не качает чужой */
export async function loadLanguage(): Promise<void> {
  document.documentElement.lang = lang;
  const content = loadContent(lang); // переводы каталога — параллельно со словарём
  if (lang === 'ru') dict = (await import('./locales/ru')).ru;
  else if (lang === 'en') dict = (await import('./locales/en')).en;
  else if (lang === 'uz') dict = (await import('./locales/uz')).uz;
  else if (lang === 'kaa') dict = (await import('./locales/kaa')).kaa;
  await content;
}

/** Сменить язык: запоминаем и перезагружаем — все строки и форматы дат сразу на новом языке */
export function setLanguage(next: Lang): void {
  if (next === lang) return;
  try {
    localStorage.setItem(KEY, next);
  } catch {
    return; // не сохранить — после перезагрузки вернулся бы прежний
  }
  location.reload();
}

const isPlural = (v: unknown): v is Plural => typeof v === 'object' && v !== null && 'other' in v;

/**
 * Перевод по ключу: t('today.greeting', { name: 'Азамат' }).
 * Для строк с числом в словаре — Plural, а число передаётся как n: t('profile.workouts', { n: 5 }).
 */
export function t(key: TKey, params?: Params): string {
  let node: unknown = dict;
  for (const part of key.split('.')) node = (node as Record<string, unknown> | undefined)?.[part];
  let text: string;
  if (typeof node === 'string') text = node;
  else if (isPlural(node)) {
    const n = Number(params?.['n'] ?? 0);
    text = node[plurals.select(n) as keyof Plural] ?? node.other;
  } else return key; // типы не дадут, но лучше ключ, чем пустота
  return params ? text.replace(/\{(\w+)\}/g, (m, k: string) => (k in params ? String(params[k]) : m)) : text;
}
