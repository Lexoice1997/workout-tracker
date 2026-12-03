// apps/web-e2e/playwright.visual.config.mts — скриншот-тесты: собранное приложение + заглушки API, один Chromium, телефон 390 px
import { defineConfig } from '@playwright/test';
import { workspaceRoot } from '@nx/devkit';

const PORT = 4310;

export default defineConfig({
  testDir: './visual',
  outputDir: '../../dist/.playwright/visual/results',
  // без платформы в имени: эталоны снимаются только в CI (Linux, docker Playwright)
  snapshotPathTemplate: '{testDir}/__screenshots__/{arg}{ext}',
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  retries: 0,
  // в CI эталон не дописывается молча: снимает только visual-baselines.yml
  updateSnapshots: process.env['CI'] ? 'none' : 'missing',
  reporter: process.env['CI'] ? [['list'], ['html', { open: 'never', outputFolder: '../../dist/.playwright/visual/report' }]] : 'list',
  expect: {
    toHaveScreenshot: { maxDiffPixelRatio: 0.002, animations: 'disabled', caret: 'hide' },
  },
  use: {
    baseURL: `http://localhost:${PORT}`,
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
    locale: 'ru-RU',
    timezoneId: 'Asia/Tashkent',
    serviceWorkers: 'block', // кэш SW между тестами сделал бы снимки нестабильными
    // локально (облачная песочница) браузер другой ревизии; в CI — тот, что в docker-образе
    launchOptions: process.env['PW_CHROMIUM'] ? { executablePath: process.env['PW_CHROMIUM'] } : {},
  },
  webServer: {
    command: `node apps/web-e2e/visual/serve.mjs dist/apps/web/browser ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env['CI'],
    cwd: workspaceRoot,
  },
});
