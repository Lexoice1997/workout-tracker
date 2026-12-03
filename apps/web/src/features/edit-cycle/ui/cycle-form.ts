// apps/web/src/features/edit-cycle/ui/cycle-form.ts — старт цикла и частота разгрузки
import { ChangeDetectionStrategy, Component, input, type OnInit, output, signal } from '@angular/core';
import type { CyclePatch } from '@web/entities/program';
import { t, TPipe } from '@web/shared/i18n';
import { formatKg } from '@web/shared/lib/format';
import { todayLocal } from '@web/shared/lib/local-date';
import { addDays } from '@web/shared/lib/iso-date';
import { UiButton, UiDatePicker, UiStepper, type DatePreset } from '@web/shared/ui';

/** Понедельник недели даты: циклы считаются неделями с понедельника */
const monday = (iso: string): string => addDays(iso, -((new Date(`${iso}T00:00:00Z`).getUTCDay() + 6) % 7));

@Component({
  selector: 'app-cycle-form',
  imports: [TPipe, UiButton, UiDatePicker, UiStepper],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './cycle-form.html',
})
export class CycleForm implements OnInit {
  readonly cycleStart = input<string | null>(null);
  readonly deloadEvery = input(6);
  readonly pending = input(false);
  readonly error = input<string | null>(null);

  readonly save = output<CyclePatch>();
  readonly dismiss = output<void>(); // не «cancel»: так называется DOM-событие

  protected readonly start = signal('');
  protected readonly every = signal(6);
  /** Вес на разгрузке: × 0,9 (в формате языка интерфейса) */
  protected readonly deloadFactor = formatKg(0.9);
  /** «Новый цикл с этой недели» — после разгрузки или перерыва */
  protected readonly presets: readonly DatePreset[] = [
    { label: t('cycleForm.thisWeek'), value: monday(todayLocal()) },
    { label: t('cycleForm.nextWeek'), value: addDays(monday(todayLocal()), 7) },
  ];

  ngOnInit(): void {
    this.start.set(this.cycleStart() ?? monday(todayLocal()));
    this.every.set(this.deloadEvery());
  }

  protected submit(): void {
    if (!this.start()) return;
    this.save.emit({ cycleStart: this.start(), deloadEvery: this.every() });
  }
}
