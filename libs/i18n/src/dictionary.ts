// libs/i18n/src/dictionary.ts — языки, загрузка словаря и перевод по ключу. Без состояния:
// «текущий язык» держит приложение (веб — модуль shared/i18n, RN — свой контекст), сюда передаёт словарь параметром.
import type { ru } from './locales/ru'; // только тип: сам словарь — отдельным чанком, как остальные
import type { Lang, Params, Paths, Plural, Translation } from './types';

export type Dictionary = Translation<typeof ru>;
/** 'today.greeting' | 'nav.profile' | … — все ключи словаря через точку */
export type TKey = Paths<typeof ru>;

export const LANGS: readonly Lang[] = ['ru', 'en', 'uz', 'kaa'];
/** Название языка на нём самом — для переключателя */
export const LANG_NAMES: Readonly<Record<Lang, string>> = { ru: 'Русский', en: 'English', uz: 'Oʻzbekcha', kaa: 'Qaraqalpaqsha' };
/** Для Intl. Каракалпакского в Intl нет: числа и месяцы — как в узбекском, дни недели подменяет приложение */
export const LOCALES: Readonly<Record<Lang, string>> = { ru: 'ru-RU', en: 'en-GB', uz: 'uz-Latn-UZ', kaa: 'uz-Latn-UZ' };

export const isLang = (v: unknown): v is Lang => v === 'ru' || v === 'en' || v === 'uz' || v === 'kaa';

/** Каждый язык — отдельный чанк: никто не качает чужой словарь */
export async function loadDictionary(lang: Lang): Promise<Dictionary> {
  switch (lang) {
    case 'ru': return (await import('./locales/ru')).ru;
    case 'en': return (await import('./locales/en')).en;
    case 'uz': return (await import('./locales/uz')).uz;
    case 'kaa': return (await import('./locales/kaa')).kaa;
  }
}

const isPlural = (v: unknown): v is Plural => typeof v === 'object' && v !== null && 'other' in v;

/**
 * Перевод по ключу: translate(dict, rules, 'today.greeting', { name: 'Азамат' }).
 * Для строк с числом в словаре — Plural, число передаётся как n. Нет ключа — сам ключ: лучше, чем пустота.
 */
export function translate(dict: Dictionary, plurals: Intl.PluralRules, key: TKey, params?: Params): string {
  let node: unknown = dict;
  for (const part of key.split('.')) node = (node as Record<string, unknown> | undefined)?.[part];
  let text: string;
  if (typeof node === 'string') text = node;
  else if (isPlural(node)) {
    const n = Number(params?.['n'] ?? 0);
    text = node[plurals.select(n) as keyof Plural] ?? node.other;
  } else return key;
  return params ? text.replace(/\{(\w+)\}/g, (m, k: string) => (k in params ? String(params[k]) : m)) : text;
}
