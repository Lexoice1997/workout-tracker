// apps/web/src/pages/nutrition/ui/nutrition.page.ts — питание за день: кольцо калорий, белок, записи
// Еду можно записать по фото или текстом (ИИ считает черновик КБЖУ), вручную или повтором недавнего.
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { waterTarget, type Meal } from '@tracker/domain';
import { MealRepository, OfflineMealRepository } from '@web/entities/meal';
import { OfflineWaterRepository, WaterRepository } from '@web/entities/water';
import { TargetsCalculator } from '@web/features/calc-targets';
import { MealAi, MealForm } from '@web/features/log-meal';
import { LOCALE, TPipe, t } from '@web/shared/i18n';
import { formatDateLabel, formatInt } from '@web/shared/lib/format';
import { UiButton, UiSheet, parseDecimal } from '@web/shared/ui';
import { NutritionStore, type MealSheet } from '../model/nutrition.store';

const TIME = new Intl.DateTimeFormat(LOCALE, { hour: '2-digit', minute: '2-digit' });
const LITERS = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 2 });
const RING = 2 * Math.PI * 52; // длина окружности кольца r=52

@Component({
  selector: 'app-nutrition-page',
  imports: [MealAi, MealForm, TargetsCalculator, TPipe, UiButton, UiSheet],
  providers: [
    NutritionStore,
    { provide: MealRepository, useClass: OfflineMealRepository },
    { provide: WaterRepository, useClass: OfflineWaterRepository },
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './nutrition.page.html',
})
export class NutritionPage {
  protected readonly store = inject(NutritionStore);
  protected readonly int = (n: number) => formatInt(Math.round(n));
  protected readonly abs = Math.abs;
  protected readonly min = Math.min;

  protected readonly kcalText = signal('');
  protected readonly proteinText = signal('');
  protected readonly waterText = signal('');
  /** Подсказка в поле цели воды: цель от веса */
  protected readonly waterAuto = computed(() => {
    const s = this.store.waterSettings();
    return String(waterTarget(null, s.weightKg));
  });
  /** 1250 → «1,25 л» */
  protected liters(ml: number): string {
    return t('water.liters', { value: LITERS.format(ml / 1000) });
  }
  protected readonly targetsInvalid = signal(false);

  /** Записи дня по времени добавления */
  protected readonly meals = computed(() =>
    [...this.store.summary().bySlot.flatMap((g) => g.meals)].sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
  );

  protected readonly ringDash = computed(() => {
    const r = this.store.summary().kcal.ratio ?? 0;
    const filled = Math.min(1, r) * RING;
    return `${filled} ${RING}`;
  });
  protected readonly ringCenter = computed(() => {
    const k = this.store.summary().kcal;
    return k.ratio === null ? '—' : `${Math.round(k.ratio * 100)}%`;
  });
  protected readonly ringLabel = computed(() => {
    const k = this.store.summary().kcal;
    return k.ratio === null ? t('nutrition.ringNoTarget') : t('nutrition.ringEaten', { percent: Math.round(k.ratio * 100) });
  });

  protected readonly proteinHint = computed(() => {
    const p = this.store.summary().protein;
    if (p.left === null) return '';
    return p.left > 0 ? t('nutrition.proteinLeft', { grams: formatInt(Math.ceil(p.left)) }) : t('nutrition.proteinDone');
  });

  protected sheetTitle(step: MealSheet): string {
    switch (step) {
      case 'menu': return t('mealSheet.title');
      case 'ai': return t('mealSheet.aiTitle');
      case 'recent': return t('nutrition.recent');
      case 'calc': return t('calc.title');
      case 'form':
        if (this.store.editingId()) return t('mealSheet.editTitle');
        return this.store.draft() ? t('mealAi.checkTitle') : t('nutrition.newMeal');
    }
  }

  protected sheetSubtitle(): string {
    return this.store.isToday() ? t('nutrition.today') : this.dateLabel(this.store.date());
  }

  /** Фото выбрано прямо в меню — к шагу ИИ с готовым превью */
  protected pickPhoto(el: HTMLInputElement): void {
    const file = el.files?.[0] ?? null;
    el.value = '';
    if (file) this.store.openAi('photo', file);
  }

  protected dateLabel(d: string): string {
    return formatDateLabel(d);
  }

  protected time(m: Meal): string {
    return TIME.format(new Date(m.createdAt));
  }

  protected openTargets(): void {
    // норму ещё не задавали — сразу калькулятор: мало кто знает свои цифры наизусть
    if (!this.store.hasTargets()) return this.store.openCalc();
    const tg = this.store.targets();
    this.kcalText.set(tg.kcal === null ? '' : String(tg.kcal));
    this.proteinText.set(tg.protein === null ? '' : String(tg.protein));
    const wc = this.store.waterSettings().customMl;
    this.waterText.set(wc === null ? '' : String(wc));
    this.targetsInvalid.set(false);
    this.store.editTargets(true);
  }

  protected saveTargets(): void {
    const parse = (s: string): number | null | undefined => {
      if (s.trim() === '') return null;
      const n = parseDecimal(s);
      return n === null ? undefined : Math.round(n);
    };
    const kcal = parse(this.kcalText());
    const protein = parse(this.proteinText());
    const water = parse(this.waterText());
    const bad =
      kcal === undefined || protein === undefined || water === undefined ||
      (water !== null && (water < 500 || water > 6000)) ||
      (kcal !== null && (kcal < 800 || kcal > 8000)) ||
      (protein !== null && (protein < 20 || protein > 500));
    this.targetsInvalid.set(bad);
    if (bad) return;
    void this.store.saveWaterTarget(water ?? null).catch(() => undefined); // ошибку покажет следующий +стакан
    void this.store.saveTargets({ kcal: kcal ?? null, protein: protein ?? null });
  }
}
