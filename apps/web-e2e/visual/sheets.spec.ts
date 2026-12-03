// apps/web-e2e/visual/sheets.spec.ts — скриншоты шторок (UiSheet) поверх экрана: открываются тем же действием, что у пользователя.
// Эталоны — только из CI, как у screens.spec.ts.
import { expect, test } from '@playwright/test';
import { mockApp, NOW } from './mock-api';
import { openSheet, SHEETS } from './scenarios';

for (const theme of ['light', 'dark'] as const) {
  test.describe(theme, () => {
    test.beforeEach(async ({ context, page }) => {
      await page.clock.setFixedTime(NOW);
      await mockApp(context, theme);
    });

    for (const s of SHEETS) {
      test(s.name, async ({ page }) => {
        await openSheet(page, s);
        await expect(page).toHaveScreenshot(`sheet-${s.name}-${theme}.png`);
      });
    }
  });
}
