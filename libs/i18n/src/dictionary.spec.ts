// libs/i18n/src/dictionary.spec.ts — vitest: словари совпадают с русским, translate() подставляет и склоняет
import { describe, expect, it } from 'vitest';
import { translate, type Dictionary } from './dictionary';
import { translateContent, type ContentTranslator } from './content';
import * as data from './content-data';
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

describe('translate()', () => {
  const rules = new Intl.PluralRules('ru-RU');
  const dict: Dictionary = ru;

  it('подставляет параметры', () =>
    expect(translate(dict, rules, 'nutrition.proteinLeft', { grams: 40 })).toBe('Добери 40 г: творог, курица или протеин'));

  it('выбирает форму множественного числа', () => {
    expect(translate(dict, rules, 'report.daysLogged', { n: 1 })).toBe('записан 1 день');
    expect(translate(dict, rules, 'report.daysLogged', { n: 3 })).toBe('записано 3 дня');
    expect(translate(dict, rules, 'report.daysLogged', { n: 5 })).toBe('записано 5 дней');
  });

  it('пустой словарь — возвращает ключ', () =>
    expect(translate({} as Dictionary, rules, 'nutrition.title')).toBe('nutrition.title'));
});

describe('translateContent()', () => {
  const tr: ContentTranslator = { data, column: 0 };

  it('русский — текст как есть', () => expect(translateContent(null, 'Жим ногами')).toBe('Жим ногами'));
  it('упражнение каталога — на язык колонки', () => expect(translateContent(tr, 'Жим ногами')).toBe('Leg press'));
  it('своё упражнение — как есть', () => expect(translateContent(tr, 'Моё упражнение')).toBe('Моё упражнение'));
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
