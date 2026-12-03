// apps/web-e2e/visual/screens.spec.ts — скриншоты ключевых экранов (390 px, светлая и тёмная тема) на заглушках API.
// Эталоны снимаются только в CI (docker Playwright): шрифты и сглаживание на Mac/Windows отличаются.
// Осознанно поменял вид — обнови эталоны: см. docs/design-system.md, раздел «Скриншот-тесты».
import { expect, test } from '@playwright/test';
import { mockApp, NOW } from './mock-api';
import { openScreen, SCREENS } from './scenarios';

for (const theme of ['light', 'dark'] as const) {
  test.describe(theme, () => {
    test.beforeEach(async ({ context, page }) => {
      await page.clock.setFixedTime(NOW); // только Date: таймеры и анимации кадров идут как обычно
      await mockApp(context, theme);
    });

    for (const s of SCREENS) {
      test(s.name, async ({ page }) => {
        await openScreen(page, s.url, s.ready);
        await expect(page).toHaveScreenshot(`${s.name}-${theme}.png`);
      });
    }
  });
}
