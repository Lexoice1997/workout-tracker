// libs/design-tokens/src/palettes.spec.ts — каждый набор цветов читается: текстовые пары ≥ 4.5:1 в обеих темах
import { contrast } from './contrast.ts';
import { primaryPalettes, secondaryPalettes } from './palettes.ts';
import { colors } from './tokens.ts';

const AA = 4.5;
const themes = ['light', 'dark'] as const;
const bg = (t: 'light' | 'dark') => [colors.bg[t], colors.surface[t], colors.surface2[t]];

describe('основной цвет', () => {
  for (const p of primaryPalettes) {
    for (const t of themes) {
      const c = p[t];
      it(`${p.id} ${t}: текст на кнопке`, () => {
        expect(contrast(c.onAccent, c.accent)).toBeGreaterThanOrEqual(AA);
        expect(contrast(c.onAccentMuted, c.accent)).toBeGreaterThanOrEqual(AA);
      });
      it(`${p.id} ${t}: акцентный текст на фоне и soft`, () => {
        for (const b of [...bg(t), c.soft]) expect(contrast(c.accentText, b)).toBeGreaterThanOrEqual(AA);
      });
    }
  }
});

describe('дополнительный цвет', () => {
  for (const p of secondaryPalettes) {
    for (const t of themes) {
      it(`${p.id} ${t}: warmText на фоне и warmSoft`, () => {
        for (const b of [...bg(t), p[t].warmSoft]) expect(contrast(p[t].warmText, b)).toBeGreaterThanOrEqual(AA);
      });
    }
  }
});

describe('базовые цвета', () => {
  for (const t of themes) {
    it(`${t}: ink, muted и danger читаются на фоне`, () => {
      for (const fg of [colors.ink[t], colors.muted[t], colors.danger[t]]) {
        for (const b of bg(t)) expect(contrast(fg, b)).toBeGreaterThanOrEqual(AA);
      }
      expect(contrast(colors.danger[t], colors.dangerSoft[t])).toBeGreaterThanOrEqual(AA);
      expect(contrast(colors.goodLabel[t], colors.goodBg[t])).toBeGreaterThanOrEqual(AA);
    });
  }
});

it('по умолчанию токены совпадают с первым набором', () => {
  expect(colors.accent.light).toBe(primaryPalettes[0].light.accent);
  expect(colors.warmText.dark).toBe(secondaryPalettes[0].dark.warmText);
});
