// apps/web/src/features/log-meal/ui/meal-form.ts — приём пищи вручную, черновик от ИИ (фото/текст) или правка записи
import { ChangeDetectionStrategy, Component, computed, input, type OnInit, output, signal } from '@angular/core';
import { MEAL_SLOTS, macrosLookOff, scaleItem, slotByHour, sumMacros, type IsoDate } from '@tracker/domain';
import type { Meal, MealDraft, MealInput, MealItem, MealSlot } from '@web/entities/meal';
import { TPipe, t, type TKey } from '@web/shared/i18n';
import { formatKg } from '@web/shared/lib/format';
import { UiButton, parseDecimal } from '@web/shared/ui';

/** Строка состава: base — от чего масштабировать КБЖУ при смене граммов */
interface Row {
  readonly key: number;
  readonly base: MealItem;
  readonly item: MealItem;
  readonly gramsText: string;
}

type MacroKey = 'kcal' | 'protein' | 'fat' | 'carbs';

/** Ключи словаря: переводить при показе — t(SLOT_LABEL[slot]) */
export const SLOT_LABEL: Readonly<Record<MealSlot, TKey>> = {
  breakfast: 'meal.slots.breakfast', lunch: 'meal.slots.lunch', dinner: 'meal.slots.dinner', snack: 'meal.slots.snack',
};

const fmt = (n: number) => formatKg(Math.round(n));
let seq = 0;
const row = (item: MealItem): Row => ({ key: ++seq, base: item, item, gramsText: formatKg(item.grams) });
const emptyItem = (): MealItem => ({ name: '', grams: 100, kcal: 0, protein: 0, fat: 0, carbs: 0 });

@Component({
  selector: 'app-meal-form',
  imports: [TPipe, UiButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './meal-form.html',
})
export class MealForm implements OnInit {
  readonly date = input.required<IsoDate>();
  readonly initial = input<Meal | null>(null); // null — новый приём пищи
  readonly draft = input<MealDraft | null>(null); // черновик от ИИ для нового приёма пищи
  readonly pending = input(false);
  readonly error = input<string | null>(null);

  readonly save = output<MealInput>();
  readonly dismiss = output<void>(); // не «cancel»: так называется DOM-событие
  readonly remove = output<void>();

  protected readonly slots = MEAL_SLOTS;
  protected readonly slotLabel = SLOT_LABEL;
  protected readonly fmt = fmt;
  protected readonly macros: readonly { key: MacroKey; label: TKey }[] = [
    { key: 'kcal', label: 'meal.macros.kcal' }, { key: 'protein', label: 'meal.macros.protein' },
    { key: 'fat', label: 'meal.macros.fat' }, { key: 'carbs', label: 'meal.macros.carbs' },
  ];

  protected readonly slot = signal<MealSlot>(slotByHour(new Date().getHours()));
  protected readonly title = signal(t(SLOT_LABEL[this.slot()]));
  protected readonly rows = signal<readonly Row[]>([row(emptyItem())]);

  protected readonly totals = computed(() => sumMacros(this.rows().map((r) => r.item)));
  protected readonly looksOff = computed(() => macrosLookOff(this.totals()));
  protected readonly valid = computed(
    () => this.title().trim().length > 0 && this.rows().length > 0 && this.rows().every((r) => r.item.name.trim().length > 0),
  );

  ngOnInit(): void {
    const d = this.draft();
    if (!this.initial() && d) {
      if (d.title.trim()) this.title.set(d.title.trim());
      if (d.items.length) this.rows.set(d.items.map(row));
      return;
    }
    const m = this.initial();
    if (!m) return;
    this.title.set(m.title);
    this.slot.set(m.slot);
    this.rows.set(m.items.map(row));
  }

  protected show(v: number): string {
    return formatKg(Math.round(v * 10) / 10);
  }

  protected setName(key: number, name: string): void {
    this.patch(key, (r) => ({ ...r, base: { ...r.base, name }, item: { ...r.item, name } }));
  }

  /** Граммы → КБЖУ пропорционально от base. Недописанное «15,» не трогаем */
  protected setGrams(key: number, text: string): void {
    const g = parseDecimal(text);
    this.patch(key, (r) => (g === null || g < 0 ? { ...r, gramsText: text } : { ...r, gramsText: text, item: scaleItem(r.base, g) }));
  }

  /** Ручная правка КБЖУ — новая точка отсчёта для масштаба */
  protected setMacro(key: number, macro: MacroKey, text: string): void {
    const v = parseDecimal(text);
    if (v === null || v < 0) return;
    this.patch(key, (r) => {
      const item = { ...r.item, [macro]: v };
      return { ...r, base: item, item };
    });
  }

  protected addRow(): void {
    this.rows.update((rs) => [...rs, row(emptyItem())]);
  }

  protected removeRow(key: number): void {
    this.rows.update((rs) => rs.filter((r) => r.key !== key));
  }

  protected submit(): void {
    if (!this.valid()) return;
    const it = this.initial();
    const d = this.draft();
    this.save.emit({
      id: it?.id ?? null,
      date: it?.date ?? this.date(),
      slot: this.slot(),
      title: this.title().trim(),
      items: this.rows().map((r) => ({ ...r.item, name: r.item.name.trim() })),
      source: it?.source ?? d?.source ?? 'manual',
      note: it?.note ?? (d?.note?.trim() ? d.note.trim().slice(0, 500) : null),
    });
  }

  private patch(key: number, f: (r: Row) => Row): void {
    this.rows.update((rs) => rs.map((r) => (r.key === key ? f(r) : r)));
  }
}
