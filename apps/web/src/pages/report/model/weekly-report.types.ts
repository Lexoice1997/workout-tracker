// apps/web/src/pages/report/model/weekly-report.types.ts
import type { IsoDate, WeeklyFacts } from '@tracker/domain';

/** Что написал ИИ по цифрам недели */
export interface ReportBody {
  readonly summary: string;
  readonly good: readonly string[];
  readonly improve: readonly string[];
  readonly plan: readonly string[];
}

export interface WeeklyReport {
  readonly id: string;
  readonly weekStart: IsoDate;
  readonly facts: WeeklyFacts;
  readonly body: ReportBody;
  readonly createdAt: string;
}

/** Ответ генерации: готово или ещё пишется (параллельный вызов уже работает) */
export type GenerateResult = { readonly status: 'ready'; readonly report: WeeklyReport } | { readonly status: 'pending' };
