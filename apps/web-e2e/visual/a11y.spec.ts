// apps/web-e2e/visual/a11y.spec.ts — доступность (axe-core, WCAG 2.1 A/AA) тех же экранов и шторок, что в скриншотах.
// Обе темы: контраст в тёмной считается отдельно. В шторке проверяем только её (фон под ней затемнён и недоступен).
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { mockApp, NOW } from './mock-api';
import { openScreen, openSheet, SCREENS, SHEETS } from './scenarios';

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

/** Нарушения коротко: правило, узлы и подсказка — чтобы по логу CI было понятно, что чинить */
async function violations(page: Page, include?: string): Promise<string[]> {
  let axe = new AxeBuilder({ page }).withTags(TAGS);
  if (include) axe = axe.include(include);
  const { violations: list } = await axe.analyze();
  return list.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(' ')} — ${n.failureSummary?.split('\n')[1]?.trim() ?? v.help}`));
}

for (const theme of ['light', 'dark'] as const) {
  test.describe(`a11y ${theme}`, () => {
    test.beforeEach(async ({ context, page }) => {
      await page.clock.setFixedTime(NOW);
      await mockApp(context, theme);
    });

    for (const s of SCREENS) {
      test(s.name, async ({ page }) => {
        await openScreen(page, s.url, s.ready);
        expect(await violations(page)).toEqual([]);
      });
    }

    for (const s of SHEETS) {
      test(`sheet ${s.name}`, async ({ page }) => {
        await openSheet(page, s);
        expect(await violations(page, '[role="dialog"]')).toEqual([]);
      });
    }
  });
}
