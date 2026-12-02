// apps/web/src/pages/nutrition/ui/nutrition.page.ts — питание за день: кольцо калорий, белок, записи
// Еду можно записать по фото или текстом (ИИ считает черновик КБЖУ), вручную или повтором недавнего.
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { waterTarget, type Meal } from '@tracker/domain';
import { MealRepository, SupabaseMealRepository } from '@web/entities/meal';
import { SupabaseWaterRepository, WaterRepository } from '@web/entities/water';
import { TargetsCalculator } from '@web/features/calc-targets';
import { MealAi, MealForm } from '@web/features/log-meal';
import { LOCALE, TPipe, t } from '@web/shared/i18n';
import { formatDateLabel, formatInt } from '@web/shared/lib/format';
import { UiButton, UiSheet, parseDecimal } from '@web/shared/ui';
import { NutritionStore, type MealSheet } from '../model/nutrition.store';

const TIME = new Intl.DateTimeFormat(LOCALE, { hour: '2-digit', minute: '2-digit' });
const LITERS = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 2 });
const RING = 2 * Math.PI * 52; // длина окружности кольца r=52
const LABEL = 'text-xs font-extrabold uppercase tracking-[0.06em] text-muted';
const INPUT = 'h-12 rounded-xl border border-stone-300 bg-surface px-3 text-base tabular-nums outline-none focus:border-accent focus:ring-2 focus:ring-accent/30';
const TILE = 'flex min-h-[112px] flex-col items-start gap-1.5 rounded-[20px] bg-surface p-3 text-left text-ink active:scale-[0.98]';
const TILE_ICON = 'mb-1 flex size-10 items-center justify-center rounded-[12px] bg-soft text-accent-text';

@Component({
  selector: 'app-nutrition-page',
  imports: [MealAi, MealForm, TargetsCalculator, TPipe, UiButton, UiSheet],
  providers: [
    NutritionStore,
    { provide: MealRepository, useClass: SupabaseMealRepository },
    { provide: WaterRepository, useClass: SupabaseWaterRepository },
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let s = store.summary();
    <div class="mx-auto flex max-w-xl flex-col gap-3.5">
      <header class="flex items-center justify-between gap-2">
        <h1 class="font-display text-2xl font-bold">{{ 'nutrition.title' | t }}</h1>
        <div class="flex items-center gap-1">
          <button type="button" class="flex size-10 items-center justify-center rounded-full bg-surface text-ink" [attr.aria-label]="'nutrition.prevDay' | t" (click)="store.shiftDay(-1)">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
          </button>
          <span class="min-w-20 px-1.5 text-center text-sm font-extrabold">{{ store.isToday() ? ('nutrition.today' | t) : dateLabel(store.date()) }}</span>
          <button type="button" class="flex size-10 items-center justify-center rounded-full bg-surface text-ink disabled:opacity-30" [attr.aria-label]="'nutrition.nextDay' | t"
                  [disabled]="store.isToday()" (click)="store.shiftDay(1)">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
          </button>
        </div>
      </header>

      <!-- Итог дня -->
      <section [attr.aria-label]="'nutrition.daySummary' | t" class="flex flex-col gap-4 rounded-3xl bg-surface p-[18px]">
        @if (store.editingTargets()) {
          <form class="flex flex-col gap-3" (submit)="$event.preventDefault(); saveTargets()">
            <div class="flex items-center justify-between gap-2">
              <h2 class="text-[15px] font-extrabold">{{ 'nutrition.dailyTargets' | t }}</h2>
              <button type="button" class="h-9 rounded-full bg-soft px-3 text-sm font-bold text-accent-text" (click)="store.openCalc()">{{ 'calc.open' | t }}</button>
            </div>
            <div class="grid grid-cols-2 gap-3">
              <label class="flex flex-col gap-1.5">
                <span class="text-[13px] text-muted">{{ 'nutrition.kcalPerDay' | t }}</span>
                <input type="text" inputmode="numeric" placeholder="2500" [value]="kcalText()" (input)="kcalText.set($any($event.target).value)" class="${INPUT}" />
              </label>
              <label class="flex flex-col gap-1.5">
                <span class="text-[13px] text-muted">{{ 'nutrition.proteinGrams' | t }}</span>
                <input type="text" inputmode="numeric" placeholder="160" [value]="proteinText()" (input)="proteinText.set($any($event.target).value)" class="${INPUT}" />
              </label>
            </div>
            <p class="-mt-1 text-[13px] text-muted">{{ 'nutrition.proteinTip' | t }}</p>
            <label class="flex flex-col gap-1.5">
              <span class="text-[13px] text-muted">{{ 'water.targetLabel' | t }}</span>
              <input type="text" inputmode="numeric" [placeholder]="waterAuto()" [value]="waterText()" (input)="waterText.set($any($event.target).value)" class="${INPUT}" />
            </label>
            <p class="-mt-1 text-[13px] text-muted">{{ 'water.targetTip' | t }}</p>
            @if (targetsInvalid()) { <p role="alert" class="text-sm text-red-600">{{ 'nutrition.targetsInvalid' | t }}</p> }
            @if (store.formError()) { <p role="alert" class="text-sm text-red-600">{{ store.formError() }}</p> }
            <div class="flex gap-2">
              <button uiButton size="md" type="submit" class="flex-1" [disabled]="store.saving()">{{ 'common.save' | t }}</button>
              <button uiButton="secondary" size="md" type="button" class="flex-1" (click)="store.editTargets(false)">{{ 'common.cancel' | t }}</button>
            </div>
          </form>
        } @else {
          <div class="flex items-center gap-4">
            <div class="relative size-28 shrink-0">
              <svg width="112" height="112" viewBox="0 0 120 120" role="img" [attr.aria-label]="ringLabel()">
                <circle cx="60" cy="60" r="52" fill="none" stroke="var(--track)" stroke-width="12" />
                <circle cx="60" cy="60" r="52" fill="none" stroke="var(--accent)" stroke-width="12" stroke-linecap="round"
                        [attr.stroke-dasharray]="ringDash()" transform="rotate(-90 60 60)" />
              </svg>
              <div class="absolute inset-0 flex items-center justify-center">
                <span class="font-display text-lg font-bold">{{ ringCenter() }}</span>
              </div>
            </div>
            <div class="flex min-w-0 flex-1 flex-col gap-1">
              @if (s.kcal.left !== null) {
                <span class="${LABEL}">{{ s.kcal.left >= 0 ? ('nutrition.left' | t) : ('nutrition.over' | t) }}</span>
                <span class="font-display text-4xl font-bold leading-[1.05] text-accent-text">{{ int(abs(s.kcal.left)) }}</span>
                <span class="text-sm text-muted">{{ 'nutrition.kcalEatenOf' | t: { eaten: int(s.kcal.value), target: int(s.kcal.target!) } }}</span>
              } @else {
                <span class="${LABEL}">{{ 'nutrition.eaten' | t }}</span>
                <span class="font-display text-4xl font-bold leading-[1.05] text-accent-text">{{ int(s.kcal.value) }}</span>
                <button type="button" class="self-start text-sm font-bold text-accent-text underline underline-offset-4" (click)="openTargets()">{{ 'nutrition.setKcalTarget' | t }}</button>
              }
            </div>
          </div>

          <div class="flex flex-col gap-2 rounded-[18px] bg-surface-2 p-3.5">
            <div class="flex items-baseline justify-between gap-2">
              <span class="text-[15px] font-extrabold">{{ 'nutrition.proteinMain' | t }}</span>
              <span class="text-sm font-bold text-muted tabular-nums">{{ s.protein.target !== null ? ('nutrition.proteinOf' | t: { value: int(s.protein.value), target: int(s.protein.target) }) : ('nutrition.proteinValue' | t: { value: int(s.protein.value) }) }}</span>
            </div>
            @if (s.protein.ratio !== null) {
              <div class="h-2.5 rounded-full bg-track" role="progressbar" [attr.aria-label]="'nutrition.protein' | t" [attr.aria-valuenow]="s.protein.value"
                   aria-valuemin="0" [attr.aria-valuemax]="s.protein.target">
                <div class="h-full rounded-full bg-warm" [style.width.%]="min(100, s.protein.ratio * 100)"></div>
              </div>
              <span class="text-[13px] text-muted">{{ proteinHint() }}</span>
            } @else {
              <span class="text-[13px] text-muted">{{ 'nutrition.proteinNoTarget' | t }}</span>
            }
          </div>
          <div class="flex items-center justify-between text-[13px] text-muted tabular-nums">
            <span>{{ 'nutrition.fatCarbs' | t: { fat: int(s.totals.fat), carbs: int(s.totals.carbs) } }}</span>
            <button type="button" class="h-9 font-bold underline-offset-4 hover:underline" (click)="openTargets()">{{ store.hasTargets() ? ('nutrition.targets' | t) : ('nutrition.setTargets' | t) }}</button>
          </div>
        }
      </section>

      <!-- Вода -->
      @let w = store.waterSummary();
      <section aria-labelledby="nu-water" class="flex flex-col gap-3 rounded-3xl bg-surface p-[18px]">
        <div class="flex items-baseline justify-between gap-2">
          <h2 id="nu-water" class="flex items-center gap-2 text-[15px] font-extrabold">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="text-water"><path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z" /></svg>
            {{ 'water.title' | t }}
          </h2>
          <span class="text-sm font-bold text-muted tabular-nums">{{ 'water.ofTarget' | t: { value: liters(w.ml), target: liters(w.targetMl) } }}</span>
        </div>
        <div class="h-2.5 rounded-full bg-track" role="progressbar" [attr.aria-label]="'water.title' | t" [attr.aria-valuenow]="w.ml" aria-valuemin="0" [attr.aria-valuemax]="w.targetMl">
          <div class="h-full rounded-full bg-water transition-[width] duration-300" [style.width.%]="min(100, w.ratio * 100)"></div>
        </div>
        <span class="text-[13px] text-muted">{{ w.leftMl > 0 ? ('water.left' | t: { value: liters(w.leftMl) }) : ('water.done' | t) }}</span>
        <div class="grid grid-cols-[1fr_1fr_auto] gap-2">
          <button type="button" class="h-12 rounded-[14px] bg-soft text-[15px] font-extrabold text-accent-text active:scale-[0.98]" (click)="store.addWater(250)">{{ 'water.add' | t: { ml: 250 } }}</button>
          <button type="button" class="h-12 rounded-[14px] bg-soft text-[15px] font-extrabold text-accent-text active:scale-[0.98]" (click)="store.addWater(500)">{{ 'water.add' | t: { ml: 500 } }}</button>
          <button type="button" class="flex size-12 items-center justify-center rounded-[14px] bg-surface-2 text-ink disabled:opacity-40" [attr.aria-label]="'water.undo' | t"
                  [disabled]="store.water().length === 0" (click)="store.undoWater()">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3" /></svg>
          </button>
        </div>
        @if (store.waterError(); as e) { <p role="alert" class="text-sm text-red-600">{{ 'common.notSaved' | t: { error: e } }}</p> }
      </section>

      <!-- Записи -->
      <section aria-labelledby="nu-list" class="flex flex-col gap-1">
        <h2 id="nu-list" class="${LABEL} mt-1 mb-0.5 px-1">{{ 'nutrition.entries' | t }}</h2>
        @switch (store.status()) {
          @case ('loading') {
            <div class="h-24 animate-pulse rounded-[20px] bg-surface"></div>
          }
          @case ('error') {
            <p class="text-sm text-red-600">{{ store.error() }}</p>
            <button uiButton="secondary" size="md" type="button" class="self-start" (click)="store.reload()">{{ 'common.retry' | t }}</button>
          }
          @case ('ready') {
            @for (m of meals(); track m.id) {
              @if (store.confirmDeleteId() === m.id) {
                <div class="flex flex-col gap-3 rounded-[20px] bg-surface p-4">
                  <p class="text-sm">{{ 'nutrition.deleteConfirm' | t: { title: m.title } }}</p>
                  <div class="flex gap-2">
                    <button uiButton="danger" size="md" type="button" class="flex-1" [disabled]="store.saving()"
                            (click)="store.remove(m.id)">{{ store.saving() ? ('nutrition.deleting' | t) : ('nutrition.yesDelete' | t) }}</button>
                    <button uiButton="secondary" size="md" type="button" class="flex-1" (click)="store.askDelete(null)">{{ 'nutrition.no' | t }}</button>
                  </div>
                </div>
              } @else {
                <button type="button" class="flex min-h-[52px] items-center gap-3.5 border-b border-line px-1 text-left transition-colors duration-700"
                        [class.bg-soft]="store.justSavedId() === m.id" (click)="store.edit(m.id)"
                        [attr.aria-label]="'nutrition.entryAria' | t: { title: m.title, kcal: int(m.totals.kcal) }">
                  <span class="w-11 font-display text-xs font-medium text-muted">{{ time(m) }}</span>
                  <span class="flex min-w-0 flex-1 flex-col gap-px">
                    <span class="truncate text-[15px] font-bold">{{ m.title }}</span>
                    <span class="text-xs font-semibold text-muted">{{ 'nutrition.proteinShort' | t: { grams: int(m.totals.protein) } }}</span>
                  </span>
                  <span class="font-display text-sm font-medium">{{ int(m.totals.kcal) }}</span>
                </button>
              }
            } @empty {
              <p class="rounded-[20px] border border-dashed border-stone-300 p-4 text-sm text-muted">
                {{ store.isToday() ? ('nutrition.emptyToday' | t) : ('nutrition.emptyDay' | t) }}
              </p>
            }
          }
        }
      </section>
      <!-- место под закреплённую кнопку -->
      <div class="h-20" aria-hidden="true"></div>
    </div>

    <!-- «Добавить еду»: прилипает к низу над нижним меню -->
    @if (!store.sheet()) {
      <div class="pointer-events-none fixed inset-x-0 bottom-[calc(72px+max(env(safe-area-inset-bottom),var(--tg-safe-area-inset-bottom,0px)))] z-20 px-5 pb-3 lg:bottom-0 lg:left-60 lg:pb-6">
        <button type="button" aria-haspopup="dialog" (click)="store.openMenu()"
                class="add-fab pointer-events-auto mx-auto flex h-14 w-full max-w-xl items-center justify-center gap-2.5 rounded-full bg-accent text-base font-extrabold text-on-accent shadow-[0_10px_30px_-8px] shadow-accent/60 active:scale-[0.98]">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
          {{ 'mealSheet.add' | t }}
        </button>
      </div>
    }

    @if (store.sheet(); as step) {
      <ui-sheet [title]="sheetTitle(step)" [subtitle]="sheetSubtitle()" [backable]="step !== 'menu' && step !== 'calc' && !store.editingId()"
                (closed)="store.closeSheet()" (back)="store.backToMenu()">
        @switch (step) {
          @case ('menu') {
            <!-- главное — фото: один тап → камера или галерея, дальше сразу превью -->
            <label class="relative flex min-h-[128px] cursor-pointer items-center gap-4 overflow-hidden rounded-[24px] bg-accent p-5 text-on-accent focus-within:ring-4 focus-within:ring-accent/30">
              <input type="file" accept="image/*" class="sr-only" (change)="pickPhoto($any($event.target))" />
              <span class="flex size-16 shrink-0 items-center justify-center rounded-[20px] bg-on-accent/15">
                <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></svg>
              </span>
              <span class="flex min-w-0 flex-col gap-1 pr-6">
                <span class="font-display text-[17px] font-bold leading-tight">{{ 'mealSheet.photo' | t }}</span>
                <span class="text-sm font-semibold text-on-accent-muted">{{ 'mealSheet.photoHint' | t }}</span>
              </span>
              <span class="absolute top-3 right-3 rounded-full bg-on-accent/15 px-2 py-0.5 text-[10px] font-extrabold tracking-wide">AI</span>
            </label>
            <div class="grid grid-cols-3 gap-2.5">
              <button type="button" class="${TILE}" (click)="store.openAi('text')">
                <span class="${TILE_ICON}"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M5 6h14M5 11h14M5 16h9" /></svg></span>
                <span class="text-sm font-extrabold">{{ 'mealSheet.text' | t }}</span>
                <span class="text-[11px] font-semibold leading-tight text-muted">{{ 'mealSheet.textHint' | t }}</span>
              </button>
              <button type="button" class="${TILE}" (click)="store.openManual()">
                <span class="${TILE_ICON}"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z" /></svg></span>
                <span class="text-sm font-extrabold">{{ 'mealSheet.manual' | t }}</span>
                <span class="text-[11px] font-semibold leading-tight text-muted">{{ 'mealSheet.manualHint' | t }}</span>
              </button>
              <button type="button" class="${TILE}" (click)="store.openRecent()">
                <span class="${TILE_ICON}"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 12a8 8 0 1 0 3-6.2M4 4v4h4" /></svg></span>
                <span class="text-sm font-extrabold">{{ 'mealSheet.repeat' | t }}</span>
                <span class="text-[11px] font-semibold leading-tight text-muted">{{ 'mealSheet.repeatHint' | t }}</span>
              </button>
            </div>
          }
          @case ('ai') {
            <app-meal-ai [initialMode]="store.aiMode()" [initialFile]="store.aiFile()" (estimated)="store.onEstimated($event)" />
          }
          @case ('form') {
            @if (store.aiInfo(); as info) {
              <div class="flex flex-col gap-1 rounded-[16px] px-3.5 py-3 text-[13px]" [class]="info.confidence === 'low' ? 'bg-warm-soft' : 'bg-soft'">
                <span class="font-bold" [class]="info.confidence === 'low' ? 'text-warm' : 'text-accent-text'">
                  {{ info.confidence === 'low' ? ('mealAi.lowConfidence' | t) : ('mealAi.checkGrams' | t) }}
                </span>
                @if (store.draft()?.note; as note) { <span class="text-ink">{{ note }}</span> }
                @if (info.remaining !== null) {
                  <span class="text-muted">{{ (info.mode === 'photo' ? 'mealAi.photosLeft' : 'mealAi.textsLeft') | t: { n: info.remaining } }}</span>
                }
              </div>
            }
            <app-meal-form [date]="store.date()" [initial]="store.editingMeal()" [draft]="store.draft()" [pending]="store.saving()" [error]="store.formError()"
                           (save)="store.save($event)" (dismiss)="store.closeSheet()" (remove)="store.askDelete(store.editingId())" />
          }
          @case ('calc') {
            <app-targets-calculator (applied)="store.onTargetsApplied($event)" />
          }
          @case ('recent') {
            @if (store.recent(); as recent) {
              <div class="flex flex-col overflow-hidden rounded-[20px] bg-surface">
                @for (m of recent; track m.id) {
                  <button type="button" class="flex min-h-14 items-center gap-3 border-b border-line px-4 text-left last:border-b-0 disabled:opacity-50"
                          [disabled]="store.saving()" (click)="store.repeat(m)">
                    <span class="flex min-w-0 flex-1 flex-col">
                      <span class="truncate text-[15px] font-bold">{{ m.title }}</span>
                      <span class="text-xs font-semibold text-muted">{{ 'nutrition.proteinShort' | t: { grams: int(m.totals.protein) } }}</span>
                    </span>
                    <span class="font-display text-sm font-medium">{{ int(m.totals.kcal) }}</span>
                    <span class="flex size-8 items-center justify-center rounded-full bg-soft text-lg font-bold text-accent-text" aria-hidden="true">+</span>
                  </button>
                } @empty {
                  <p class="p-4 text-sm text-muted">{{ 'nutrition.nothingToRepeat' | t }}</p>
                }
              </div>
            } @else if (!store.formError()) {
              <div class="h-40 animate-pulse rounded-[20px] bg-surface" [attr.aria-label]="'common.loading' | t"></div>
            }
            @if (store.formError(); as e) { <p role="alert" class="text-sm text-red-600">{{ e }}</p> }
          }
        }
      </ui-sheet>
    }
  `,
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
