// apps/web/src/features/add-exercise/ui/exercise-picker.ts — упражнение в тренировку: поиск по каталогу или своё новое
import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { EQUIPMENT_OPTIONS, type CatalogExercise, type Equipment, type NewExercise } from '@web/entities/program';
import { LOCALE, t, TPipe, type TKey } from '@web/shared/i18n';

/** «Жим Гантелей» и «жим гантелеи» — одно и то же для поиска */
const norm = (s: string) => s.trim().toLocaleLowerCase(LOCALE).replace(/ё/g, 'е');
const CHIP = 'h-10 rounded-full px-3.5 text-sm font-bold';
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
  imports: [TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (creating()) {
      <form class="flex flex-col gap-3.5" (submit)="$event.preventDefault(); submitNew()">
        <div class="flex flex-col gap-1.5">
          <label for="new-ex-name" class="text-xs font-extrabold uppercase tracking-[0.06em] text-muted">{{ 'picker.name' | t }}</label>
          <input id="new-ex-name" type="text" autocomplete="off" maxlength="80" [placeholder]="'picker.namePlaceholder' | t"
                 class="h-12 rounded-[14px] bg-surface px-4 text-base text-ink outline-none placeholder:text-muted focus:ring-2 focus:ring-accent-text"
                 [value]="name()" (input)="name.set($any($event.target).value)" />
        </div>
        <fieldset class="flex flex-col gap-1.5">
          <legend class="mb-1.5 text-xs font-extrabold uppercase tracking-[0.06em] text-muted">{{ 'picker.equipmentLabel' | t }}</legend>
          <div class="flex flex-wrap gap-2">
            @for (e of equipment; track e.value) {
              <button type="button" role="radio" [attr.aria-checked]="e.value === kind()" (click)="kind.set(e.value)"
                      class="${CHIP}" [class]="e.value === kind() ? 'bg-accent text-on-accent' : 'bg-surface text-ink'">{{ label(e.value) }}</button>
            }
          </div>
        </fieldset>
        @if (problem(); as p) { <p role="alert" class="text-sm font-semibold text-warm">{{ p }}</p> }
        @if (error(); as e) { <p role="alert" class="text-sm text-red-600">{{ e }}</p> }
        <button type="submit" class="h-14 rounded-[18px] bg-accent text-base font-extrabold text-on-accent disabled:opacity-50"
                [disabled]="problem() !== null || pending()">{{ (pending() ? 'picker.adding' : 'picker.addToWorkout') | t }}</button>
        <button type="button" class="h-11 text-sm font-bold text-muted" (click)="creating.set(false)">{{ 'picker.backToList' | t }}</button>
      </form>
    } @else {
      <div class="flex flex-col gap-3">
        <label for="ex-search" class="sr-only">{{ 'picker.search' | t }}</label>
        <input id="ex-search" type="search" autocomplete="off" enterkeyhint="search" [placeholder]="'picker.search' | t"
               class="h-12 rounded-[14px] bg-surface px-4 text-base text-ink outline-none placeholder:text-muted focus:ring-2 focus:ring-accent-text"
               [value]="query()" (input)="query.set($any($event.target).value)" />
        @if (error(); as e) { <p role="alert" class="text-sm text-red-600">{{ e }}</p> }
        @if (catalog(); as list) {
          @if (suggestedShown().length) {
            <!-- замена: сначала похожие (та же группа мышц), ниже — весь каталог -->
            <h3 class="px-1 text-xs font-extrabold uppercase tracking-[0.06em] text-muted">{{ 'picker.suggested' | t }}</h3>
            <ul class="overflow-hidden rounded-[20px] bg-surface">
              @for (e of suggestedShown(); track e.id) {
                <li class="border-b border-line last:border-b-0">
                  <button type="button" class="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left text-ink disabled:opacity-45"
                          [disabled]="pending()" (click)="pick.emit(e)">
                    <span class="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span class="text-[15px] font-extrabold">{{ e.name }}</span>
                      <span class="text-[13px] font-semibold text-muted">{{ label(e.equipment) }}</span>
                    </span>
                  </button>
                </li>
              }
            </ul>
            <h3 class="px-1 text-xs font-extrabold uppercase tracking-[0.06em] text-muted">{{ 'picker.all' | t }}</h3>
          }
          <ul class="overflow-hidden rounded-[20px] bg-surface">
            <li class="border-b border-line">
              <button type="button" class="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left font-extrabold text-accent-text" (click)="startNew()">
                <span class="flex size-9 shrink-0 items-center justify-center rounded-full border-2 border-dashed border-accent-text text-lg" aria-hidden="true">+</span>
                <span class="min-w-0 truncate">{{ query().trim() && !exact() ? ('picker.customNamed' | t: { name: query().trim() }) : ('picker.custom' | t) }}</span>
              </button>
            </li>
            @for (e of filtered(); track e.id) {
              <li class="border-b border-line last:border-b-0">
                <button type="button" class="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left text-ink disabled:opacity-45"
                        [disabled]="taken().has(e.id) || pending()" (click)="pick.emit(e)">
                  <span class="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span class="text-[15px] font-extrabold">{{ e.name }}</span>
                    <span class="text-[13px] font-semibold text-muted">{{ taken().has(e.id) ? ('picker.taken' | t) : label(e.equipment) }}</span>
                  </span>
                </button>
              </li>
            } @empty {
              <li class="px-4 py-4 text-sm font-semibold text-muted">{{ 'picker.notFound' | t }}</li>
            }
          </ul>
        } @else if (!error()) {
          <div class="h-64 animate-pulse rounded-[20px] bg-surface" [attr.aria-label]="'picker.loadingCatalog' | t"></div>
        }
      </div>
    }
  `,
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
