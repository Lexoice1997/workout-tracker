// apps/web/src/shared/ui/stepper/stepper.ts — UI-кит: − значение +
import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';
import { TPipe } from '@web/shared/i18n';
import { hapticSelection } from '@web/shared/lib/telegram';

@Component({
  selector: 'ui-stepper',
  imports: [TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './stepper.html',
})
export class UiStepper {
  readonly value = model.required<number>(); // [(value)]="reps"
  readonly min = input(0);
  readonly max = input(99);
  readonly step = input(1);
  /** Для скринридера: «повторы, подход 2» */
  readonly label = input.required<string>();

  protected change(delta: number): void {
    hapticSelection(); // в Telegram — лёгкая вибрация, в браузере ничего
    this.value.update((v) => Math.min(this.max(), Math.max(this.min(), Number((v + delta).toFixed(2)))));
  }
}
