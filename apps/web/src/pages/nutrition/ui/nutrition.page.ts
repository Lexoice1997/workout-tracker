// apps/web/src/pages/nutrition/ui/nutrition.page.ts — питание за день: кольцо калорий, белок, записи
// Фото еды считает Claude в своём приложении (коннектор meal-mcp), здесь — дневник, итоги и правка.
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import type { Meal } from '@tracker/domain';
import { MealRepository, SupabaseMealRepository } from '@web/entities/meal';
import { MealForm } from '@web/features/log-meal';
import { formatDateLabel } from '@web/shared/lib/format';
import { UiButton, parseDecimal } from '@web/shared/ui';
import { NutritionStore } from '../model/nutrition.store';

const INT = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 });
const TIME = new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' });
const RING = 2 * Math.PI * 52; // длина окружности кольца r=52
const LABEL = 'text-xs font-extrabold uppercase tracking-[0.06em] text-muted';
const INPUT = 'h-12 rounded-xl border border-stone-300 bg-surface px-3 text-base tabular-nums outline-none focus:border-accent focus:ring-2 focus:ring-accent/30';
const ACTION = 'flex min-h-[92px] flex-col items-start justify-between rounded-[18px] p-3 text-left';

@Component({
  selector: 'app-nutrition-page',
  imports: [MealForm, UiButton],
  providers: [
    NutritionStore,
    { provide: MealRepository, useClass: SupabaseMealRepository },
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let s = store.summary();
    <div class="mx-auto flex max-w-xl flex-col gap-3.5">
      <header class="flex items-center justify-between gap-2">
        <h1 class="font-display text-2xl font-bold">Питание</h1>
        <div class="flex items-center gap-1">
          <button type="button" class="flex size-10 items-center justify-center rounded-full bg-surface text-ink" aria-label="Предыдущий день" (click)="store.shiftDay(-1)">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
          </button>
          <span class="min-w-20 px-1.5 text-center text-sm font-extrabold">{{ store.isToday() ? 'Сегодня' : dateLabel(store.date()) }}</span>
          <button type="button" class="flex size-10 items-center justify-center rounded-full bg-surface text-ink disabled:opacity-30" aria-label="Следующий день"
                  [disabled]="store.isToday()" (click)="store.shiftDay(1)">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
          </button>
        </div>
      </header>

      <!-- Итог дня -->
      <section aria-label="Итог дня" class="flex flex-col gap-4 rounded-3xl bg-surface p-[18px]">
        @if (store.editingTargets()) {
          <form class="flex flex-col gap-3" (submit)="$event.preventDefault(); saveTargets()">
            <h2 class="text-[15px] font-extrabold">Цели на день</h2>
            <div class="grid grid-cols-2 gap-3">
              <label class="flex flex-col gap-1.5">
                <span class="text-[13px] text-muted">Ккал в день</span>
                <input type="text" inputmode="numeric" placeholder="2500" [value]="kcalText()" (input)="kcalText.set($any($event.target).value)" class="${INPUT}" />
              </label>
              <label class="flex flex-col gap-1.5">
                <span class="text-[13px] text-muted">Белок, г</span>
                <input type="text" inputmode="numeric" placeholder="160" [value]="proteinText()" (input)="proteinText.set($any($event.target).value)" class="${INPUT}" />
              </label>
            </div>
            <p class="-mt-1 text-[13px] text-muted">Белок — 1,6–2,2 г на кг веса. Пусто — без цели.</p>
            @if (targetsInvalid()) { <p role="alert" class="text-sm text-red-600">Ккал 800–8000, белок 20–500 г.</p> }
            @if (store.formError()) { <p role="alert" class="text-sm text-red-600">{{ store.formError() }}</p> }
            <div class="flex gap-2">
              <button uiButton size="md" type="submit" class="flex-1" [disabled]="store.saving()">Сохранить</button>
              <button uiButton="secondary" size="md" type="button" class="flex-1" (click)="store.editTargets(false)">Отмена</button>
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
                <span class="${LABEL}">{{ s.kcal.left >= 0 ? 'Осталось' : 'Перебор' }}</span>
                <span class="font-display text-4xl font-bold leading-[1.05] text-accent-text">{{ int(abs(s.kcal.left)) }}</span>
                <span class="text-sm text-muted">ккал · съедено {{ int(s.kcal.value) }} из {{ int(s.kcal.target!) }}</span>
              } @else {
                <span class="${LABEL}">Съедено</span>
                <span class="font-display text-4xl font-bold leading-[1.05] text-accent-text">{{ int(s.kcal.value) }}</span>
                <button type="button" class="self-start text-sm font-bold text-accent-text underline underline-offset-4" (click)="openTargets()">ккал · задать цель</button>
              }
            </div>
          </div>

          <div class="flex flex-col gap-2 rounded-[18px] bg-surface-2 p-3.5">
            <div class="flex items-baseline justify-between gap-2">
              <span class="text-[15px] font-extrabold">Белок — главное</span>
              <span class="text-sm font-bold text-muted tabular-nums">{{ int(s.protein.value) }}{{ s.protein.target !== null ? ' из ' + int(s.protein.target) : '' }} г</span>
            </div>
            @if (s.protein.ratio !== null) {
              <div class="h-2.5 rounded-full bg-track" role="progressbar" aria-label="Белок" [attr.aria-valuenow]="s.protein.value"
                   aria-valuemin="0" [attr.aria-valuemax]="s.protein.target">
                <div class="h-full rounded-full bg-warm" [style.width.%]="min(100, s.protein.ratio * 100)"></div>
              </div>
              <span class="text-[13px] text-muted">{{ proteinHint() }}</span>
            } @else {
              <span class="text-[13px] text-muted">Задай цель по белку — подскажу, сколько добрать.</span>
            }
          </div>
          <div class="flex items-center justify-between text-[13px] text-muted tabular-nums">
            <span>Жиры {{ int(s.totals.fat) }} г · углеводы {{ int(s.totals.carbs) }} г</span>
            <button type="button" class="h-9 font-bold underline-offset-4 hover:underline" (click)="openTargets()">{{ store.hasTargets() ? 'Цели' : 'Задать цели' }}</button>
          </div>
        }
      </section>

      <!-- Добавить -->
      @if (store.editing() === 'new') {
        <section class="rounded-3xl bg-surface p-4" aria-labelledby="nu-new">
          <h2 id="nu-new" class="mb-3 text-[15px] font-extrabold">Новый приём пищи</h2>
          <app-meal-form [date]="store.date()" [pending]="store.saving()" [error]="store.formError()"
                         (save)="store.save($event)" (dismiss)="store.edit(null)" />
        </section>
      } @else {
        <section aria-label="Добавить" class="grid grid-cols-2 gap-2.5">
          <button type="button" class="${ACTION} bg-accent text-on-accent" (click)="store.edit('new')">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z" /></svg>
            <span class="flex flex-col"><span class="text-[15px] font-extrabold">Вручную</span><span class="text-xs font-bold text-on-accent-muted">продукты и граммы</span></span>
          </button>
          <button type="button" class="${ACTION} bg-surface text-ink" [attr.aria-expanded]="store.recent() !== null" (click)="store.toggleRecent()">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true" class="text-accent-text"><path d="M4 12a8 8 0 1 0 3-6.2M4 4v4h4" /></svg>
            <span class="flex flex-col"><span class="text-[15px] font-extrabold">Повторить</span><span class="text-xs font-semibold text-muted">из недавних</span></span>
          </button>
        </section>
        @if (store.recent(); as recent) {
          <section aria-label="Недавние блюда" class="flex flex-col overflow-hidden rounded-[20px] bg-surface">
            @for (m of recent; track m.id) {
              <button type="button" class="flex min-h-14 items-center gap-3 border-b border-line px-4 text-left last:border-b-0 disabled:opacity-50"
                      [disabled]="store.saving()" (click)="store.repeat(m)">
                <span class="flex min-w-0 flex-1 flex-col">
                  <span class="truncate text-[15px] font-bold">{{ m.title }}</span>
                  <span class="text-xs font-semibold text-muted">белок {{ int(m.totals.protein) }} г</span>
                </span>
                <span class="font-display text-sm font-medium">{{ int(m.totals.kcal) }}</span>
                <span class="text-xl font-bold text-accent-text" aria-hidden="true">+</span>
              </button>
            } @empty {
              <p class="p-4 text-sm text-muted">Пока нечего повторить — добавь первое блюдо вручную.</p>
            }
          </section>
        }
        @if (store.formError() && !store.editing()) { <p role="alert" class="text-sm text-red-600">{{ store.formError() }}</p> }
        <p class="px-1 text-[13px] text-muted">Фото тарелки — в приложение Claude с подписью «запиши»: коннектор «Дневник питания» посчитает КБЖУ и добавит запись сюда.</p>
      }

      <!-- Записи -->
      <section aria-labelledby="nu-list" class="flex flex-col gap-1">
        <h2 id="nu-list" class="${LABEL} mt-1 mb-0.5 px-1">Записи</h2>
        @switch (store.status()) {
          @case ('loading') {
            <div class="h-24 animate-pulse rounded-[20px] bg-surface"></div>
          }
          @case ('error') {
            <p class="text-sm text-red-600">{{ store.error() }}</p>
            <button uiButton="secondary" size="md" type="button" class="self-start" (click)="store.reload()">Повторить</button>
          }
          @case ('ready') {
            @for (m of meals(); track m.id) {
              @if (store.confirmDeleteId() === m.id) {
                <div class="flex flex-col gap-3 rounded-[20px] bg-surface p-4">
                  <p class="text-sm">Удалить «{{ m.title }}»? Это не отменить.</p>
                  <div class="flex gap-2">
                    <button uiButton="danger" size="md" type="button" class="flex-1" [disabled]="store.saving()"
                            (click)="store.remove(m.id)">{{ store.saving() ? 'Удаляю…' : 'Да, удалить' }}</button>
                    <button uiButton="secondary" size="md" type="button" class="flex-1" (click)="store.askDelete(null)">Нет</button>
                  </div>
                </div>
              } @else if (store.editing() === m.id) {
                <div class="rounded-[20px] bg-surface p-4">
                  <app-meal-form [date]="store.date()" [initial]="m" [pending]="store.saving()" [error]="store.formError()"
                                 (save)="store.save($event)" (dismiss)="store.edit(null)" (remove)="store.askDelete(m.id)" />
                </div>
              } @else {
                <button type="button" class="flex min-h-[52px] items-center gap-3.5 border-b border-line px-1 text-left" (click)="store.edit(m.id)"
                        [attr.aria-label]="m.title + ', ' + int(m.totals.kcal) + ' ккал, изменить'">
                  <span class="w-11 font-display text-xs font-medium text-muted">{{ time(m) }}</span>
                  <span class="flex min-w-0 flex-1 flex-col gap-px">
                    <span class="truncate text-[15px] font-bold">{{ m.title }}</span>
                    <span class="text-xs font-semibold text-muted">белок {{ int(m.totals.protein) }} г</span>
                  </span>
                  <span class="font-display text-sm font-medium">{{ int(m.totals.kcal) }}</span>
                </button>
              }
            } @empty {
              <p class="rounded-[20px] border border-dashed border-stone-300 p-4 text-sm text-muted">
                {{ store.isToday() ? 'Сегодня ещё ничего — добавь приём пищи.' : 'В этот день записей нет.' }}
              </p>
            }
          }
        }
      </section>
    </div>
  `,
})
export class NutritionPage {
  protected readonly store = inject(NutritionStore);
  protected readonly int = (n: number) => INT.format(Math.round(n));
  protected readonly abs = Math.abs;
  protected readonly min = Math.min;

  protected readonly kcalText = signal('');
  protected readonly proteinText = signal('');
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
    return k.ratio === null ? 'Цель по калориям не задана' : `Съедено ${Math.round(k.ratio * 100)}% нормы калорий`;
  });

  protected readonly proteinHint = computed(() => {
    const p = this.store.summary().protein;
    if (p.left === null) return '';
    return p.left > 0 ? `Добери ${INT.format(Math.ceil(p.left))} г: творог, курица или протеин` : 'Норма белка на сегодня выполнена';
  });

  protected dateLabel(d: string): string {
    return formatDateLabel(d);
  }

  protected time(m: Meal): string {
    return TIME.format(new Date(m.createdAt));
  }

  protected openTargets(): void {
    const t = this.store.targets();
    this.kcalText.set(t.kcal === null ? '' : String(t.kcal));
    this.proteinText.set(t.protein === null ? '' : String(t.protein));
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
    const bad =
      kcal === undefined || protein === undefined ||
      (kcal !== null && (kcal < 800 || kcal > 8000)) ||
      (protein !== null && (protein < 20 || protein > 500));
    this.targetsInvalid.set(bad);
    if (bad) return;
    void this.store.saveTargets({ kcal: kcal ?? null, protein: protein ?? null });
  }
}
