// apps/web-e2e/lighthouse/run.mjs — Lighthouse по собранному приложению: холодная загрузка /login на эмуляции телефона.
// Почему /login: закрытые экраны требуют живой Supabase, а стартовый бандл, шрифты и стили у них общие.
// Порог ниже — провал job. Отчёт: dist/.lighthouse/report.html (в CI — артефакт).
// Запуск: node apps/web-e2e/lighthouse/run.mjs (нужна сборка dist/apps/web/browser)
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import lighthouse from 'lighthouse';

const PORT = 4320;
const CDP = 9223;
/** Минимальные оценки 0…1. Производительность в CI шумит на ±5 — порог с запасом */
const MIN = { performance: 0.85, accessibility: 0.95, 'best-practices': 0.9, seo: 0.8 };
const OUT = 'dist/.lighthouse';

const server = spawn('node', ['apps/web-e2e/visual/serve.mjs', 'dist/apps/web/browser', String(PORT)], { stdio: 'ignore' });
const browser = await chromium.launch({
  args: [`--remote-debugging-port=${CDP}`],
  ...(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {}),
});

try {
  await new Promise((r) => setTimeout(r, 500)); // сервер поднимается мгновенно, но не синхронно
  const result = await lighthouse(`http://localhost:${PORT}/login`, {
    port: CDP,
    output: 'html',
    logLevel: 'error',
    onlyCategories: Object.keys(MIN),
  });
  if (!result) throw new Error('Lighthouse не вернул результат');

  mkdirSync(OUT, { recursive: true });
  writeFileSync(`${OUT}/report.html`, String(result.report));

  const { categories, audits } = result.lhr;
  let failed = false;
  for (const [id, min] of Object.entries(MIN)) {
    const score = categories[id]?.score ?? 0;
    const ok = score >= min;
    failed ||= !ok;
    console.log(`${ok ? '✓' : '✗'} ${id}: ${Math.round(score * 100)} (порог ${Math.round(min * 100)})`);
  }
  for (const id of ['first-contentful-paint', 'largest-contentful-paint', 'total-blocking-time', 'cumulative-layout-shift']) {
    console.log(`  ${audits[id]?.title}: ${audits[id]?.displayValue}`);
  }
  if (failed) {
    console.log(`::error::Lighthouse ниже порога — отчёт ${OUT}/report.html`);
    process.exitCode = 1;
  }
} finally {
  await browser.close();
  server.kill();
}
