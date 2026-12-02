// steiger.config.mjs — линтер архитектуры Feature-Sliced Design (pnpm exec steiger apps/web/src)
import fsd from '@feature-sliced/steiger-plugin';
import { defineConfig } from 'steiger';

export default defineConfig([
  ...fsd.configs.recommended,
  {
    rules: {
      // Формы и действия держим в features, даже если их пока зовёт одна страница:
      // так страница остаётся тонкой, а фича переиспользуется без переезда.
      'fsd/insignificant-slice': 'off',
    },
  },
]);
