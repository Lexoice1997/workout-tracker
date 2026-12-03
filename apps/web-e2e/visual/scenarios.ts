// apps/web-e2e/visual/scenarios.ts — что снимаем и проверяем: экраны и шторки. Общее для скриншотов и a11y.
import type { Page } from '@playwright/test';
import { settle } from './mock-api';

/** Экран: адрес и элемент, который появляется, когда данные пришли */
export const SCREENS = [
  { name: 'today', url: '/today', ready: 'main h1, main h2' },
  { name: 'workout', url: '/workout?day=d1', ready: 'app-exercise-log' },
  { name: 'program', url: '/program', ready: 'app-exercise-thumb' },
  { name: 'history', url: '/history', ready: 'article' },
  { name: 'records', url: '/records', ready: 'app-exercise-thumb' },
  { name: 'nutrition', url: '/nutrition', ready: 'main h1' },
  { name: 'settings', url: '/settings', ready: 'details' },
] as const;

export interface Sheet {
  readonly name: string;
  readonly url: string;
  readonly open: (page: Page) => Promise<void>;
}

export const SHEETS: readonly Sheet[] = [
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

/** Открыть экран и дождаться данных, миниатюр и шрифтов */
export async function openScreen(page: Page, url: string, ready = 'main'): Promise<void> {
  await page.goto(url);
  await page.locator(ready).first().waitFor();
  await settle(page);
}

/** Открыть шторку поверх её экрана */
export async function openSheet(page: Page, s: Sheet): Promise<void> {
  await openScreen(page, s.url);
  await s.open(page);
  await page.getByRole('dialog').last().waitFor();
  await settle(page);
}
