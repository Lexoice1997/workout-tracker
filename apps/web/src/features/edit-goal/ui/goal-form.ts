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
  templateUrl: './goal-form.html',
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
