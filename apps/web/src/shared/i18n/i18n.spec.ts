// apps/web/src/shared/i18n/i18n.spec.ts — vitest: t() веба подгружает словарь и переводит. Сверка словарей — libs/i18n
import { beforeAll, describe, expect, it } from 'vitest';
import { loadLanguage, t } from './i18n';

describe('t()', () => {
  beforeAll(() => loadLanguage()); // словари — отдельные чанки, русский тоже

  it('подставляет параметры', () =>
    expect(t('nutrition.proteinLeft', { grams: 40 })).toBe('Добери 40 г: творог, курица или протеин'));

  it('выбирает форму множественного числа', () => {
    expect(t('report.daysLogged', { n: 1 })).toBe('записан 1 день');
    expect(t('report.daysLogged', { n: 5 })).toBe('записано 5 дней');
  });
});
