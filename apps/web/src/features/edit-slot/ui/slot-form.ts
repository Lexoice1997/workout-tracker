// apps/web/src/features/edit-slot/ui/slot-form.ts — слот программы: новый или правка; упражнение (в т.ч. своё), схема, старт, шаг
import { ChangeDetectionStrategy, Component, computed, input, type OnInit, output, signal } from '@angular/core';
import { ExerciseThumb } from '@web/entities/exercise';
import { EQUIPMENT_OPTIONS, type CatalogExercise, type Equipment, type NewExercise, type ProgramSlot, type SlotPatch } from '@web/entities/program';
import { t, TPipe } from '@web/shared/i18n';
import { formatKg } from '@web/shared/lib/format';
import { UiButton, UiNumberInput, UiStepper } from '@web/shared/ui';

const NEW = '__new__';

const EQUIPMENT = EQUIPMENT_OPTIONS;

@Component({
  selector: 'app-slot-form',
  imports: [ExerciseThumb, TPipe, UiButton, UiNumberInput, UiStepper],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './slot-form.html',
})
export class SlotForm implements OnInit {
  readonly slot = input<ProgramSlot | null>(null); // null — новый слот
  readonly removable = input(true);
  readonly catalog = input<readonly CatalogExercise[]>([]);
  readonly pending = input(false);
  readonly error = input<string | null>(null);

  readonly save = output<SlotPatch>();
  readonly dismiss = output<void>(); // не «cancel»: так называется DOM-событие
  readonly remove = output<void>();
  /** Открыть выбор упражнения: шторку держит страница, ответ — через pick() / pickNew() */
  readonly choose = output<void>();

  protected readonly newName = signal('');
  protected readonly newEquipment = signal<Equipment>('machine');
  protected readonly kg = formatKg;
  protected readonly exerciseId = signal('');
  protected readonly sets = signal(3);
  protected readonly repMin = signal(8);
  protected readonly repMax = signal(12);
  protected readonly startKg = signal<number | null>(null);
  protected readonly stepKg = signal<number | null>(null);
  protected readonly isMain = signal(false);

  protected readonly exercise = computed(() => this.catalog().find((e) => e.id === this.exerciseId()) ?? null);
  protected readonly replaced = computed(() => {
    const s = this.slot();
    return s !== null && this.exerciseId() !== '' && this.exerciseId() !== s.exerciseId;
  });
  protected readonly isNew = computed(() => this.exerciseId() === NEW);
  protected readonly chosenName = computed(() => (this.isNew() ? this.newName().trim() : (this.exercise()?.name ?? '')) || null);
  protected readonly isBodyweight = computed(() =>
    this.isNew() ? this.newEquipment() === 'bodyweight' : this.exercise()?.equipment === 'bodyweight');
  /** Шаг «по каталогу»: у своего упражнения — по снаряду */
  protected readonly catalogStep = computed(() =>
    this.isNew() ? (EQUIPMENT.find((e) => e.value === this.newEquipment())?.step ?? null) : (this.exercise()?.defaultStepKg ?? null));
  protected readonly effectiveStep = computed(() => this.stepKg() ?? this.catalogStep());
  protected readonly catalogStepLabel = computed(() => {
    const d = this.catalogStep();
    return d ? formatKg(d) : '—';
  });

  protected readonly problem = computed<string | null>(() => {
    if (this.isNew()) {
      const name = this.newName().trim();
      if (!name) return t('slotForm.errors.noName');
      if (this.catalog().some((e) => e.name.toLowerCase() === name.toLowerCase())) return t('slotForm.errors.duplicate');
    }
    if (this.repMax() < this.repMin()) return t('slotForm.errors.range');
    const step = this.stepKg();
    if (step !== null && step <= 0) return t('slotForm.errors.step');
    return null;
  });

  protected readonly valid = computed(() => this.exerciseId() !== '' && this.problem() === null);

  protected readonly dirty = computed(() => {
    const s = this.slot();
    if (!s) return true; // новый слот — сохранять можно сразу после выбора упражнения
    return (
      this.exerciseId() !== s.exerciseId || this.sets() !== s.sets || this.repMin() !== s.repMin ||
      this.repMax() !== s.repMax || this.startKg() !== s.startKg || this.stepKg() !== s.ownStepKg || this.isMain() !== s.isMain
    );
  });

  ngOnInit(): void {
    const s = this.slot();
    if (!s) return; // новый: дефолты сигналов — 3 × 8–12
    this.exerciseId.set(s.exerciseId);
    this.sets.set(s.sets);
    this.repMin.set(s.repMin);
    this.repMax.set(s.repMax);
    this.startKg.set(s.startKg);
    this.stepKg.set(s.ownStepKg);
    this.isMain.set(s.isMain);
  }

  /** id полей уникальны на странице: форм может быть несколько (по слоту) */
  protected id(name: string): string {
    return `slot-${this.slot()?.id ?? 'new'}-${name}`;
  }

  /** Выбор из каталога (шторка страницы) */
  pick(e: CatalogExercise): void {
    this.changeExercise(e.id);
  }

  /** Своё упражнение: создастся при сохранении слота (SlotPatch.newExercise) */
  pickNew(n: NewExercise): void {
    this.newName.set(n.name);
    this.newEquipment.set(n.equipment);
    this.changeExercise(NEW);
  }

  private changeExercise(id: string): void {
    this.exerciseId.set(id);
    const s = this.slot();
    if (s && id === s.exerciseId) {
      this.startKg.set(s.startKg); // вернул как было — вернуть и цифры
      this.stepKg.set(s.ownStepKg);
      return;
    }
    this.startKg.set(null); // вес старого упражнения к новому не относится
    this.stepKg.set(null);  // шаг — из каталога нового
  }

  /** Низ поднялся выше верха → тянем верх за собой */
  protected setMin(v: number): void {
    this.repMin.set(v);
    if (this.repMax() < v) this.repMax.set(v);
  }

  protected submit(): void {
    if (!this.valid() || !this.dirty()) return;
    const name = this.newName().trim();
    this.save.emit({
      newExercise: this.isNew() ? { name, equipment: this.newEquipment(), defaultStepKg: this.catalogStep() } : null,
      exerciseId: this.isNew() ? '' : this.exerciseId(),
      sets: this.sets(),
      repMin: this.repMin(),
      repMax: this.repMax(),
      startKg: this.startKg(),
      stepKg: this.stepKg(),
      isMain: this.isMain(),
    });
  }
}
