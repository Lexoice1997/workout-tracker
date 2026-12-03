// apps/web/src/pages/exercise/lib/technique/technique.types.ts — текст техники упражнения каталога, по media_slug
export interface Technique {
  readonly steps: readonly string[];
  readonly mistakes: readonly string[];
}
export type TechniqueBook = Readonly<Record<string, Technique>>;
