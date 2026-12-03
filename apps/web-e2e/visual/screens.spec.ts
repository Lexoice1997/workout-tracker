// apps/web-e2e/visual/screens.spec.ts — скриншоты ключевых экранов (390 px, светлая и тёмная тема) на заглушках API.
// Эталоны снимаются только в CI (docker Playwright): шрифты и сглаживание на Mac/Windows отличаются.
// Осознанно поменял вид — обнови эталоны: см. docs/design-system.md, раздел «Скриншот-тесты».
import { expect, test } from '@playwright/test';
import { mockApp, NOW } from './mock-api';

const SCREENS = [
  { name: 'today', url: '/today', ready: 'main h1, main h2' },
  { name: 'workout', url: '/workout?day=d1', ready: 'app-exercise-log' },
  { name: 'program', url: '/program', ready: 'app-exercise-thumb' },
  { name: 'history', url: '/history', ready: 'article' },
  { name: 'records', url: '/records', ready: 'app-exercise-thumb' },
  { name: 'nutrition', url: '/nutrition', ready: 'main h1' },
  { name: 'settings', url: '/settings', ready: 'details' },
] as const;

for (const theme of ['light', 'dark'] as const) {
  test.describe(theme, () => {
    test.beforeEach(async ({ context, page }) => {
      await page.clock.setFixedTime(NOW); // только Date: таймеры и анимации кадров идут как обычно
      await mockApp(context, theme);
    });

    for (const s of SCREENS) {
      test(s.name, async ({ page }) => {
        await page.goto(s.url);
        await page.locator(s.ready).first().waitFor();
        // миниатюры и шрифты догружаются после разметки — без них снимок «мигает»
        await page.waitForFunction(() => Array.from(document.images).every((i) => i.complete));
        await page.evaluate(() => document.fonts.ready);
        await expect(page).toHaveScreenshot(`${s.name}-${theme}.png`);
      });
    }
  });
}
