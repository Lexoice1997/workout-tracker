// apps/web/src/entities/meal/api/meal-estimator.ts — оценка КБЖУ через Edge Function estimate-meal (Claude)
// supabase-js 2.x: functions.invoke сам подставляет JWT пользователя
import { inject, Injectable } from '@angular/core';
import { FunctionsHttpError } from '@supabase/functions-js';
import type { MealItem } from '@tracker/domain';
import { SUPABASE } from '@web/shared/api';
import { lang } from '@web/shared/i18n';
import { parseItems } from './supabase-meal.repository';

export type EstimateRequest =
  | { readonly mode: 'photo'; readonly image: string; readonly mediaType: 'image/jpeg'; readonly comment?: string }
  | { readonly mode: 'text'; readonly text: string };

export interface MealEstimate {
  readonly isFood: boolean;
  readonly title: string;
  readonly items: readonly MealItem[];
  readonly confidence: 'low' | 'medium' | 'high';
  readonly notes: string;
  /** Сколько попыток этого вида осталось на сегодня; null — без лимита */
  readonly remaining: number | null;
}

/** Ошибка с кодом сервера: limit — лимит на день, остальное — сбой */
export class EstimateError extends Error {
  constructor(readonly code: string, message: string, readonly limit: number | null = null) {
    super(message);
  }
}

interface RawResponse {
  readonly estimate?: {
    readonly is_food?: unknown;
    readonly title?: unknown;
    readonly items?: unknown;
    readonly confidence?: unknown;
    readonly notes?: unknown;
  };
  readonly remaining?: unknown;
}

@Injectable({ providedIn: 'root' })
export class MealEstimator {
  private readonly sb = inject(SUPABASE);

  async estimate(req: EstimateRequest): Promise<MealEstimate> {
    const { data, error } = await this.sb.functions.invoke<RawResponse>('estimate-meal', { body: { ...req, lang } });
    if (error) {
      if (error instanceof FunctionsHttpError) {
        // тело ошибки функции: { error, code, limit? }
        const body = (await error.context.json().catch(() => null)) as { error?: string; code?: string; limit?: number } | null;
        throw new EstimateError(body?.code ?? 'http', body?.error ?? error.message, body?.limit ?? null);
      }
      throw new EstimateError('network', error.message);
    }
    const e = data?.estimate;
    if (!e) throw new EstimateError('empty', 'Пустой ответ');
    const confidence = e.confidence === 'low' || e.confidence === 'high' ? e.confidence : 'medium';
    return {
      isFood: e.is_food !== false,
      title: typeof e.title === 'string' ? e.title.slice(0, 120) : '',
      items: parseItems(e.items), // мусор от модели отбрасываем, а не роняем форму
      confidence,
      notes: typeof e.notes === 'string' ? e.notes : '',
      remaining: typeof data.remaining === 'number' ? data.remaining : null,
    };
  }
}
