// apps/web-e2e/visual/sheets.spec.ts — скриншоты шторок (UiSheet) поверх экрана: открываются тем же действием, что у пользователя.
// Эталоны — только из CI, как у screens.spec.ts.
import { expect, test, type Page } from '@playwright/test';
import { mockApp, NOW, settle } from './mock-api';

interface Sheet {
  readonly name: string;
  readonly url: string;
  readonly open: (page: Page) => Promise<void>;
}

const SHEETS: readonly Sheet[] = [
  {
    name: 'add-meal',
    url: '/nutrition',
    open: (p) => p.getByRole('button', { name: 'Добавить еду' }).click(),
  },
  {
    name: 'manual-meal',
    url: '/nutrition',
    open: async (p) => {
      await p.getByRole('button', { name: 'Добавить еду' }).click();
      await p.getByRole('dialog').getByRole('button', { name: /Вручную/ }).click();
    },
  },
  {
    name: 'rest',
    url: '/workout?day=d1',
    open: (p) => p.locator('app-exercise-log').first().getByRole('button', { name: /Совет: отдых/ }).click(),
  },
  {
    name: 'swap',
    url: '/workout?day=d1',
    open: (p) => p.locator('app-exercise-log').first().getByRole('button', { name: 'Заменить' }).click(),
  },
  {
    name: 'finish',
    url: '/workout?day=d1',
    open: (p) => p.getByRole('button', { name: 'Завершить', exact: true }).click(),
  },
  {
    name: 'pick-exercise',
    url: '/program',
    open: async (p) => {
      // «Изменить» у первого упражнения дня → в форме кнопка выбора упражнения открывает пикер
      await p.locator('li').filter({ has: p.locator('app-exercise-thumb') }).first().getByRole('button', { name: 'Изменить' }).click();
      await p.getByRole('button', { name: /Жим штанги лёжа/ }).last().click();
    },
  },
];

for (const theme of ['light', 'dark'] as const) {
  test.describe(theme, () => {
    test.beforeEach(async ({ context, page }) => {
      await page.clock.setFixedTime(NOW);
      await mockApp(context, theme);
    });

    for (const s of SHEETS) {
      test(s.name, async ({ page }) => {
        await page.goto(s.url);
        await page.locator('main').first().waitFor();
        await settle(page);
        await s.open(page);
        await page.getByRole('dialog').last().waitFor();
        await settle(page);
        await expect(page).toHaveScreenshot(`sheet-${s.name}-${theme}.png`);
      });
    }
  });
}
