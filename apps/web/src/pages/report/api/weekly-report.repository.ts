// apps/web/src/pages/report/api/weekly-report.repository.ts — недельный отчёт: цифры из базы → факты → ИИ
// supabase-js 2.x. Факты считает @tracker/domain (weeklyFacts), текст пишет Edge Function weekly-report.
import { inject, Injectable } from '@angular/core';
import { FunctionsHttpError } from '@supabase/functions-js';
import type { Json } from '@tracker/db-types';
import { weeklyFacts, type IsoDate, type WeeklyFacts, type WeeklyWorkout } from '@tracker/domain';
import { SUPABASE } from '@web/shared/api';
import { lang, tc } from '@web/shared/i18n';
import { addDays } from '@web/shared/lib/iso-date';
import type { GenerateResult, ReportBody, WeeklyReport } from '../model/weekly-report.types';

const COLUMNS = 'id, week_start, facts, body, created_at';
/** Сколько недель истории нужно для рекордов и сравнения «к трём прошлым неделям» */
const HISTORY_WEEKS = 12;

const n = (v: unknown): number => {
  const x = Number(v); // numeric из Postgres может прийти строкой
  return Number.isFinite(x) ? x : 0;
};
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string') : []);

function toBody(raw: Json | null): ReportBody | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  return {
    summary: typeof r['summary'] === 'string' ? r['summary'] : '',
    good: strings(r['good']),
    improve: strings(r['improve']),
    plan: strings(r['plan']),
  };
}

interface Row {
  readonly id: string;
  readonly week_start: string;
  readonly facts: Json;
  readonly body: Json | null;
  readonly created_at: string;
}

/** Строка без body (упавший или ещё не готовый отчёт) — не показываем */
function toModel(r: Row): WeeklyReport | null {
  const body = toBody(r.body);
  if (!body) return null;
  return { id: r.id, weekStart: r.week_start, facts: r.facts as unknown as WeeklyFacts, body, createdAt: r.created_at };
}

export class ReportError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
  }
}

@Injectable({ providedIn: 'root' })
export class WeeklyReportRepository {
  private readonly sb = inject(SUPABASE);

  /** Готовые отчёты, новые сверху */
  async list(limit = 12): Promise<WeeklyReport[]> {
    const { data, error } = await this.sb
      .from('weekly_reports')
      .select(COLUMNS)
      .eq('status', 'ready')
      .order('week_start', { ascending: false })
      .limit(limit);
    if (error) throw new Error(error.message);
    return (data ?? []).map(toModel).filter((r): r is WeeklyReport => r !== null);
  }

  /** Цифры недели из своих данных (RLS): тренировки, еда, цели, вес */
  async collectFacts(weekStart: IsoDate): Promise<WeeklyFacts> {
    const end = addDays(weekStart, 6);
    const from = addDays(weekStart, -7 * HISTORY_WEEKS);
    const [workouts, meals, profile, program, body] = await Promise.all([
      this.sb
        .from('workouts')
        .select('date, is_deload, set_logs(exercise_id, weight_kg, reps, weights, exercises(name))')
        .gte('date', from)
        .lte('date', end),
      this.sb.from('meals').select('date, kcal, protein_g, fat_g, carbs_g').gte('date', weekStart).lte('date', end),
      this.sb.from('profiles').select('goal, kcal_target, protein_target_g').maybeSingle(),
      this.sb.from('programs').select('program_days(id)').eq('is_active', true).not('user_id', 'is', null).maybeSingle(),
      this.sb.from('body_metrics').select('date, weight_kg').not('weight_kg', 'is', null).lte('date', end).order('date'),
    ]);
    for (const r of [workouts, meals, profile, program, body]) if (r.error) throw new Error(r.error.message);

    const list: WeeklyWorkout[] = (workouts.data ?? []).map((w) => ({
      date: w.date,
      isDeload: w.is_deload,
      logs: w.set_logs.map((l) => ({
        exerciseId: l.exercise_id,
        exercise: l.exercises ? tc(l.exercises.name) : '?',
        weightKg: n(l.weight_kg),
        reps: l.reps,
        weights: l.weights?.map(n) ?? null,
      })),
    }));

    return weeklyFacts({
      weekStart,
      goal: profile.data?.goal ?? null,
      plannedPerWeek: program.data?.program_days.length ?? 0,
      workouts: list,
      meals: (meals.data ?? []).map((m) => ({
        date: m.date,
        totals: { kcal: n(m.kcal), protein: n(m.protein_g), fat: n(m.fat_g), carbs: n(m.carbs_g) },
      })),
      targets: { kcal: profile.data?.kcal_target ?? null, protein: profile.data?.protein_target_g ?? null },
      bodyWeights: (body.data ?? []).map((b) => ({ date: b.date, weightKg: n(b.weight_kg) })),
    });
  }

  /** Попросить ИИ написать отчёт; готовый за эту неделю функция вернёт без нового запроса к API */
  async generate(weekStart: IsoDate, facts: WeeklyFacts): Promise<GenerateResult> {
    const { data, error } = await this.sb.functions.invoke<{ status: string; report?: Row }>('weekly-report', {
      body: { weekStart, facts, lang },
    });
    if (error) {
      if (error instanceof FunctionsHttpError) {
        const body = (await error.context.json().catch(() => null)) as { error?: string; code?: string } | null;
        throw new ReportError(body?.code ?? 'http', body?.error ?? error.message);
      }
      throw new ReportError('network', error.message);
    }
    const report = data?.status === 'ready' && data.report ? toModel(data.report) : null;
    return report ? { status: 'ready', report } : { status: 'pending' };
  }
}
