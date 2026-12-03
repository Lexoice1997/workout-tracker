// apps/web/src/pages/workout/lib/rest-advice.ts — тексты совета по отдыху: правило в @tracker/domain, здесь только подписи
import { restAdvice, type PlanSlot, type RestKind } from '@tracker/domain';
import { t, type TKey } from '@web/shared/i18n';

const RANGE: Readonly<Record<RestKind, TKey>> = {
  strength: 'restAdvice.range.strength',
  compound: 'restAdvice.range.compound',
  accessory: 'restAdvice.range.accessory',
  isolation: 'restAdvice.range.isolation',
  endurance: 'restAdvice.range.endurance',
};
const WHY: Readonly<Record<RestKind, TKey>> = {
  strength: 'restAdvice.why.strength',
  compound: 'restAdvice.why.compound',
  accessory: 'restAdvice.why.accessory',
  isolation: 'restAdvice.why.isolation',
  endurance: 'restAdvice.why.endurance',
};

/** Чип под названием, когда таймер выключен: «Совет: отдых 2–3 мин» */
export const restTip = (slot: PlanSlot): string => t('log.restTip', { range: t(RANGE[restAdvice(slot).kind]) });

/** Строка в шторке отдыха: «Совет: 2–3 мин — базовое упражнение» */
export const restAdviceLine = (slot: PlanSlot): string => {
  const { kind } = restAdvice(slot);
  return t('restAdvice.advice', { range: t(RANGE[kind]), why: t(WHY[kind]) });
};
