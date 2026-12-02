// apps/web/src/shared/i18n/date-format.ts — Intl.DateTimeFormat на языке интерфейса.
// Каракалпакского в Intl нет: форматируем по-узбекски (месяцы те же), а дни недели подставляем свои.
import { lang, LOCALE } from './i18n';

// индекс — Date.getUTCDay(): 0 = воскресенье
const KAA_LONG = ['ekshembi', 'duyshembi', 'siyshembi', 'sárshembi', 'piyshembi', 'juma', 'shembi'] as const;
const KAA_SHORT = ['eks', 'duy', 'siy', 'sár', 'piy', 'jum', 'she'] as const;

export type DateFormat = Pick<Intl.DateTimeFormat, 'format' | 'formatToParts'>;

/** Как new Intl.DateTimeFormat(LOCALE, options), но с каракалпакскими днями недели */
export function dateFormat(options: Intl.DateTimeFormatOptions): DateFormat {
  const fmt = new Intl.DateTimeFormat(LOCALE, options);
  if (lang !== 'kaa' || !options.weekday) return fmt;
  const names = options.weekday === 'long' ? KAA_LONG : KAA_SHORT;
  const utc = options.timeZone === 'UTC';
  const parts = (date?: Date | number): Intl.DateTimeFormatPart[] => {
    const d = new Date(date ?? Date.now());
    const day = utc ? d.getUTCDay() : d.getDay();
    return fmt.formatToParts(d).map((p) => (p.type === 'weekday' ? { ...p, value: names[day] ?? p.value } : p));
  };
  return {
    format: (date?: Date | number) => parts(date).map((p) => p.value).join(''),
    formatToParts: parts,
  };
}
