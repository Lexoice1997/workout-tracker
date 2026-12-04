// apps/web/src/shared/i18n/i18n.ts — язык интерфейса веба. Словари и перевод — @tracker/i18n, здесь только «текущий язык».
// Язык выбирается один раз при загрузке и не меняется без перезагрузки: поэтому t() — простая функция, без сигналов.
// ВАЖНО: не звать t() на верхнем уровне модуля — словарь подгружается в main.ts уже после импорта модулей.
// В константах держать ключи (TKey), переводить при показе.
import {
  isLang, loadContent, loadDictionary, LOCALES, translate, type Dictionary, type Lang, type Params, type TKey,
} from '@tracker/i18n';
import { setContent } from './content';

export { LANG_NAMES, LANGS, type Dictionary, type Lang, type Params, type Plural, type TKey, type Translation } from '@tracker/i18n';

const KEY = 'lang';

/** Сохранённый выбор; без выбора — русский (у нынешних пользователей телефон часто на английском, а привыкли к русскому) */
function detect(): Lang {
  try {
    const saved = localStorage.getItem(KEY);
    if (isLang(saved)) return saved;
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

/** main.ts: до старта Angular подгрузить словарь и выставить <html lang>. Переводы каталога — параллельно */
export async function loadLanguage(): Promise<void> {
  document.documentElement.lang = lang;
  const [d, content] = await Promise.all([loadDictionary(lang), loadContent(lang)]);
  dict = d;
  setContent(content);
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

/**
 * Перевод по ключу: t('today.greeting', { name: 'Азамат' }).
 * Для строк с числом в словаре — Plural, а число передаётся как n: t('profile.workouts', { n: 5 }).
 */
export const t = (key: TKey, params?: Params): string => translate(dict, plurals, key, params);
