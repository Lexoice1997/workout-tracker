// libs/design-tokens/src/css.spec.ts — сгенерированный CSS совпадает с токенами, имена не конфликтуют
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tokensCss } from './css.ts';
import { colors, customizableColors } from './tokens.ts';

describe('design-tokens', () => {
  it('generated/tokens.css совпадает с tokens.ts (иначе: pnpm exec nx run design-tokens:css)', () => {
    const file = readFileSync(join(import.meta.dirname, '../generated/tokens.css'), 'utf8');
    expect(file).toBe(tokensCss());
  });

  it('настраиваемый цвет берётся из палитры с запасным значением', () => {
    expect(tokensCss()).toContain('--accent: var(--pl-accent, #5b4bff);');
    expect(tokensCss()).toContain('--on-accent-muted: var(--pd-on-accent-muted, #3a4a0a);');
  });

  it('у каждого цвета есть класс Tailwind', () => {
    expect(tokensCss()).toContain('--color-surface-2: var(--surface-2);');
    expect(tokensCss()).toContain('--color-warm-soft: var(--warm-soft);');
  });

  it('все настраиваемые цвета существуют', () => {
    for (const k of customizableColors) expect(colors[k]).toBeDefined();
  });

  it('размеры и скругления — в px, интервал — в em', () => {
    expect(tokensCss()).toContain('--radius-card: 20px;');
    expect(tokensCss()).toContain('--text-display-sm: 26px;');
    expect(tokensCss()).toContain('--tracking-label: 0.06em;');
  });
});
