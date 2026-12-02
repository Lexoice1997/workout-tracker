// apps/web/src/features/edit-goal/ui/goal-form.ts — создать / изменить / убрать цель
import { ChangeDetectionStrategy, Component, computed, input, type OnInit, output, signal } from '@angular/core';
import type { ExerciseOption, GoalInput, GoalItem } from '@web/entities/goal';
import { TPipe, t } from '@web/shared/i18n';
import { todayLocal } from '@web/shared/lib/local-date';
import { addDays, addMonths } from '@web/shared/lib/iso-date';
import { UiButton, UiDatePicker, UiNumberInput, UiStepper, type DatePreset } from '@web/shared/ui';

@Component({
  selector: 'app-goal-form',
  imports: [TPipe, UiButton, UiDatePicker, UiNumberInput, UiStepper],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form class="flex flex-col gap-3" (submit)="$event.preventDefault(); submit()">
      @if (!item()) {
        <div class="flex flex-col gap-2">
          <label for="goal-exercise" class="text-sm font-medium">{{ 'goal.exercise' | t }}</label>
          <select id="goal-exercise" class="h-12 rounded-xl border border-stone-300 bg-white px-3 text-base"
                  [value]="exerciseId()" (change)="exerciseId.set($any($event.target).value)">
            <option value="" disabled>{{ 'goal.pickExercise' | t }}</option>
            @for (e of exercises(); track e.id) { <option [value]="e.id">{{ e.name }}</option> }
          </select>
        </div>
      }
      <div class="flex items-center justify-between gap-3">
        <label for="goal-kg" class="text-sm text-stone-600">{{ 'goal.weightKg' | t }}</label>
        <ui-number-input inputId="goal-kg" [label]="'goal.weightLabel' | t" [step]="2.5" [value]="kg()" (valueChange)="kg.set($event)" />
      </div>
      <div class="flex items-center justify-between gap-3">
        <span class="text-sm text-stone-600">{{ 'goal.reps' | t }}</span>
        <ui-stepper [label]="'goal.repsLabel' | t" [min]="1" [max]="15" [value]="reps()" (valueChange)="reps.set($event)" />
      </div>
      <div class="flex items-center justify-between gap-3">
        <label for="goal-deadline" class="text-sm text-stone-600">{{ 'goal.byDate' | t }}</label>
        <ui-date-picker inputId="goal-deadline" [label]="'goal.deadlineLabel' | t" [min]="tomorrow" [presets]="presets" [(value)]="deadline" />
      </div>

      @if (error()) { <p role="alert" class="text-sm text-red-700">{{ error() }}</p> }

      <div class="flex gap-2">
        <button uiButton size="md" type="submit" class="flex-1" [disabled]="!valid() || pending()">
          {{ pending() ? ('common.saving' | t) : ('common.save' | t) }}
        </button>
        <button uiButton="secondary" size="md" type="button" class="flex-1" (click)="dismiss.emit()">{{ 'common.cancel' | t }}</button>
      </div>
      @if (item()) {
        <button type="button" class="self-start text-sm font-medium text-red-700" (click)="remove.emit()">{{ 'goal.remove' | t }}</button>
      }
    </form>
  `,
})
export class GoalForm implements OnInit {
  readonly item = input<GoalItem | null>(null);           // null — новая цель
  readonly exercises = input<readonly ExerciseOption[]>([]);
  readonly pending = input(false);
  readonly error = input<string | null>(null);

  readonly save = output<GoalInput>();
  readonly dismiss = output<void>(); // не «cancel»: так называется DOM-событие
  readonly remove = output<void>();

  protected readonly today = todayLocal();
  protected readonly tomorrow = addDays(this.today, 1);
  protected readonly presets: readonly DatePreset[] = [
    { label: t('goal.inMonths', { n: 3 }), value: addMonths(this.today, 3) },
    { label: t('goal.inMonths', { n: 6 }), value: addMonths(this.today, 6) },
  ];
  protected readonly exerciseId = signal('');
  protected readonly kg = signal<number | null>(null);
  protected readonly reps = signal(8);
  protected readonly deadline = signal('2027-05-01');

  protected readonly valid = computed(
    () => this.exerciseId() !== '' && (this.kg() ?? 0) > 0 && this.reps() >= 1 && this.deadline() > this.today,
  );

  ngOnInit(): void {
    const it = this.item();
    if (!it) return;
    this.exerciseId.set(it.goal.exerciseId);
    this.kg.set(it.goal.targetKg);
    this.reps.set(it.goal.targetReps);
    this.deadline.set(it.goal.deadline);
  }

  protected submit(): void {
    const kg = this.kg();
    if (!this.valid() || kg === null) return;
    this.save.emit({
      id: this.item()?.id,
      exerciseId: this.exerciseId(),
      targetKg: kg,
      targetReps: this.reps(),
      deadline: this.deadline(),
    });
  }
}
