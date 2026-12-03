// apps/web/src/features/add-exercise/ui/exercise-picker.ts — упражнение в тренировку: поиск по каталогу или своё новое
import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { EQUIPMENT_OPTIONS, type CatalogExercise, type Equipment, type NewExercise } from '@web/entities/program';
import { LOCALE, t, TPipe, type TKey } from '@web/shared/i18n';
import { ExerciseThumb } from '@web/entities/exercise';

/** «Жим Гантелей» и «жим гантелеи» — одно и то же для поиска */
const norm = (s: string) => s.trim().toLocaleLowerCase(LOCALE).replace(/ё/g, 'е');
/** Подписи снарядов — свои ключи: из EQUIPMENT_OPTIONS берём только значение и шаг */
const EQUIPMENT_LABELS: Readonly<Record<Equipment, TKey>> = {
  barbell: 'picker.equipment.barbell',
  dumbbell: 'picker.equipment.dumbbell',
  machine: 'picker.equipment.machine',
  cable: 'picker.equipment.cable',
  bodyweight: 'picker.equipment.bodyweight',
};

@Component({
  selector: 'app-exercise-picker',
  imports: [TPipe, ExerciseThumb],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './exercise-picker.html',
})
export class ExercisePicker {
  /** null — каталог ещё грузится */
  readonly catalog = input<readonly CatalogExercise[] | null>(null);
  /** Упражнения, которые уже есть в тренировке: второй раз не добавляем */
  readonly taken = input<ReadonlySet<string>>(new Set());
  readonly pending = input(false);
  readonly error = input<string | null>(null);
  /** Похожие упражнения — блоком над каталогом, пока ничего не ищут */
  readonly suggested = input<readonly CatalogExercise[]>([]);
  /** Кнопка формы «своё упражнение»: в тренировке — «Добавить», в программе — «Выбрать» */
  readonly submitLabel = input<TKey>('picker.addToWorkout');

  readonly pick = output<CatalogExercise>();
  readonly create = output<NewExercise>();

  protected readonly equipment = EQUIPMENT_OPTIONS;
  protected readonly query = signal('');
  protected readonly creating = signal(false);
  protected readonly name = signal('');
  protected readonly kind = signal<Equipment>('machine');

  /** Все слова запроса — в названии, в любом порядке */
  protected readonly filtered = computed(() => {
    const words = norm(this.query()).split(/\s+/).filter(Boolean);
    const list = this.catalog() ?? [];
    return words.length === 0 ? list : list.filter((e) => words.every((w) => norm(e.name).includes(w)));
  });
  protected readonly suggestedShown = computed(() => (this.query().trim() ? [] : this.suggested()));
  protected readonly exact = computed(() => (this.catalog() ?? []).some((e) => norm(e.name) === norm(this.query())));

  protected readonly problem = computed<string | null>(() => {
    const name = this.name().trim();
    if (!name) return t('picker.nameRequired');
    if ((this.catalog() ?? []).some((e) => norm(e.name) === norm(name))) return t('picker.duplicate');
    return null;
  });

  protected label(e: Equipment): string {
    return t(EQUIPMENT_LABELS[e]);
  }

  protected startNew(): void {
    this.name.set(this.exact() ? '' : this.query().trim());
    this.creating.set(true);
  }

  protected submitNew(): void {
    if (this.problem() !== null || this.pending()) return;
    const step = EQUIPMENT_OPTIONS.find((o) => o.value === this.kind())?.step ?? null;
    this.create.emit({ name: this.name().trim(), equipment: this.kind(), defaultStepKg: step });
  }
}
