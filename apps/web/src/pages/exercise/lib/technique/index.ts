// apps/web/src/pages/exercise/lib/technique/index.ts — техника на языке интерфейса; словари грузятся по требованию
import type { Lang } from '@web/shared/i18n';
import type { TechniqueBook } from './technique.types';

export type { Technique, TechniqueBook } from './technique.types';

/** Явные import() — сборщик режет каждый язык в свой чанк, на экран приходит только нужный */
export function loadTechnique(lang: Lang): Promise<TechniqueBook> {
  switch (lang) {
    case 'en': return import('./en').then((m) => m.TECHNIQUE);
    case 'uz': return import('./uz').then((m) => m.TECHNIQUE);
    case 'kaa': return import('./kaa').then((m) => m.TECHNIQUE);
    default: return import('./ru').then((m) => m.TECHNIQUE);
  }
}
