// apps/web/src/shared/i18n/i18n.spec.ts — vitest: t() и словари
import { beforeAll, describe, expect, it } from 'vitest';
import { loadLanguage, t } from './i18n';
import { en } from './locales/en';
import { kaa } from './locales/kaa';
import { ru } from './locales/ru';
import { uz } from './locales/uz';

/** Все пути словаря: 'nutrition.title', 'review.skipped', … (Plural — лист) */
function paths(node: unknown, prefix = ''): string[] {
  if (typeof node === 'string') return [prefix];
  const obj = node as Record<string, unknown>;
  if ('other' in obj && typeof obj['other'] === 'string') return [prefix];
  return Object.entries(obj).flatMap(([k, v]) => paths(v, prefix ? `${prefix}.${k}` : k));
}

/** {name}, {n} — плейсхолдеры строки (у Plural — всех форм) */
function placeholders(dict: unknown, path: string): string[] {
  let node: unknown = dict;
  for (const part of path.split('.')) node = (node as Record<string, unknown>)[part];
  const texts = typeof node === 'string' ? [node] : Object.values(node as Record<string, string>);
  return [...new Set(texts.flatMap((s) => s.match(/\{\w+\}/g) ?? []))].sort();
}

describe('t()', () => {
  beforeAll(() => loadLanguage()); // словари — отдельные чанки, русский тоже

  it('подставляет параметры', () =>
    expect(t('nutrition.proteinLeft', { grams: 40 })).toBe('Добери 40 г: творог, курица или протеин'));

  it('выбирает форму множественного числа', () => {
    expect(t('report.daysLogged', { n: 1 })).toBe('записан 1 день');
    expect(t('report.daysLogged', { n: 3 })).toBe('записано 3 дня');
    expect(t('report.daysLogged', { n: 5 })).toBe('записано 5 дней');
  });
});

describe('словари', () => {
  const reference = paths(ru).sort();
  const dicts = { en, uz, kaa } as const;

  it.each(Object.keys(dicts))('%s: те же ключи, что в русском', (lang) =>
    expect(paths(dicts[lang as keyof typeof dicts]).sort()).toEqual(reference));

  it.each(Object.keys(dicts))('%s: те же плейсхолдеры, что в русском', (lang) => {
    const dict = dicts[lang as keyof typeof dicts];
    const broken = reference.filter((p) => placeholders(dict, p).join() !== placeholders(ru, p).join());
    expect(broken).toEqual([]);
  });
});
