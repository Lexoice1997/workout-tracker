// apps/web/src/shared/i18n/content.ts — tc(): перевод текстов из базы (каталог, шаблоны, дни) на язык интерфейса.
// Переводим при чтении в мапперах. Данные и логика — @tracker/i18n, здесь только загруженные переводы.
import { translateContent, type ContentTranslator } from '@tracker/i18n';

let content: ContentTranslator | null = null; // null — русский (или ещё не загружено): текст как есть

/** loadLanguage() — вместе со словарём */
export const setContent = (c: ContentTranslator | null): void => {
  content = c;
};

/** Незнакомое (своё упражнение, переименованный день) — как есть */
export function tc(text: string): string;
export function tc(text: string | null): string | null;
export function tc(text: string | null): string | null {
  return text === null ? null : translateContent(content, text);
}
