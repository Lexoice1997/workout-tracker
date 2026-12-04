// libs/i18n/src/index.ts — public API: словари ru · en · uz · kaa и чистые функции перевода (общие для веба и React Native)
export type { Lang, Params, Paths, Plural, Translation } from './types';
export {
  isLang, LANG_NAMES, LANGS, LOCALES, loadDictionary, translate, type Dictionary, type TKey,
} from './dictionary';
export { loadContent, translateContent, type ContentData, type ContentTranslator } from './content';
