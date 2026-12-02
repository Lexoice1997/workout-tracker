// apps/web/src/entities/profile/api/body-profile.repository.ts — данные для калькулятора нормы: пол, год рождения,
// рост, активность и цель (profiles) + последний вес из замеров (body_metrics). supabase-js 2.x
import { inject, Injectable } from '@angular/core';
import type { Activity, FitnessGoal, Sex } from '@tracker/domain';
import { SUPABASE } from '@web/shared/api';

export interface BodyProfileDraft {
  readonly sex: Sex | null;
  readonly birthYear: number | null;
  readonly heightCm: number | null;
  readonly activity: Activity | null;
  readonly goal: FitnessGoal | null;
  /** Последний вес из замеров; null — замеров ещё нет */
  readonly weightKg: number | null;
}

const SEX: readonly Sex[] = ['male', 'female'];
const ACTIVITY: readonly Activity[] = ['low', 'light', 'moderate', 'high'];
const GOAL: readonly FitnessGoal[] = ['muscle', 'strength', 'lean', 'fit'];
const pick = <T extends string>(list: readonly T[], v: string | null | undefined): T | null =>
  v && (list as readonly string[]).includes(v) ? (v as T) : null;

@Injectable({ providedIn: 'root' })
export class BodyProfileRepository {
  private readonly sb = inject(SUPABASE);

  async load(): Promise<BodyProfileDraft> {
    const [profile, weight] = await Promise.all([
      this.sb.from('profiles').select('sex, birth_year, height_cm, activity, goal').maybeSingle(),
      this.sb.from('body_metrics').select('weight_kg').not('weight_kg', 'is', null).order('date', { ascending: false }).limit(1).maybeSingle(),
    ]);
    if (profile.error) throw new Error(profile.error.message);
    const p = profile.data;
    return {
      sex: pick(SEX, p?.sex),
      birthYear: p?.birth_year ?? null,
      heightCm: p?.height_cm ?? null,
      activity: pick(ACTIVITY, p?.activity),
      goal: pick(GOAL, p?.goal),
      weightKg: weight.data?.weight_kg != null ? Number(weight.data.weight_kg) : null,
    };
  }

  /** Анкета и посчитанная норма — одной записью в профиль (строки может не быть — upsert) */
  async save(body: { sex: Sex; birthYear: number; heightCm: number; activity: Activity; goal: FitnessGoal },
             targets: { kcal: number; protein: number }): Promise<void> {
    const { error } = await this.sb.from('profiles').upsert(
      {
        sex: body.sex,
        birth_year: body.birthYear,
        height_cm: body.heightCm,
        activity: body.activity,
        goal: body.goal,
        kcal_target: targets.kcal,
        protein_target_g: targets.protein,
      },
      { onConflict: 'user_id' },
    );
    if (error) throw new Error(error.message);
  }
}
