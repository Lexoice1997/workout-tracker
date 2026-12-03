// apps/web/src/features/edit-day/ui/day-form.ts — название и день недели тренировки
import { ChangeDetectionStrategy, Component, computed, input, type OnInit, output, signal } from '@angular/core';
import type { DayPatch, ProgramDay } from '@web/entities/program';
import { dateFormat, LOCALE, TPipe } from '@web/shared/i18n';
import { UiButton } from '@web/shared/ui';

// Полные названия дней на языке интерфейса: 2024-01-01 — понедельник; с заглавной, как в списке
const WEEKDAY_LONG = dateFormat({ weekday: 'long', timeZone: 'UTC' });
const WEEKDAYS: readonly string[] = Array.from({ length: 7 }, (_, i) => {
  const s = WEEKDAY_LONG.format(new Date(Date.UTC(2024, 0, 1 + i)));
  return s.charAt(0).toLocaleUpperCase(LOCALE) + s.slice(1);
});

@Component({
  selector: 'app-day-form',
  imports: [TPipe, UiButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './day-form.html',
})
export class DayForm implements OnInit {
  readonly day = input<ProgramDay | null>(null);
  readonly others = input<readonly ProgramDay[]>([]); // остальные дни — для предупреждения о совпадении
  readonly pending = input(false);
  readonly error = input<string | null>(null);

  readonly save = output<DayPatch>();
  readonly dismiss = output<void>(); // не «cancel»: так называется DOM-событие
  readonly remove = output<void>();

  protected readonly weekdays = WEEKDAYS;
  protected readonly title = signal('');
  protected readonly weekday = signal<number | null>(null);

  protected readonly clash = computed(() => {
    const wd = this.weekday();
    return wd === null ? null : (this.others().find((d) => d.weekday === wd && d.id !== this.day()?.id)?.title ?? null);
  });

  ngOnInit(): void {
    const d = this.day();
    if (d) {
      this.title.set(d.title);
      this.weekday.set(d.weekday);
    }
  }

  protected fid(name: string): string {
    return `day-${this.day()?.id ?? 'new'}-${name}`;
  }

  protected setWeekday(v: string): void {
    this.weekday.set(v === '' ? null : Number(v));
  }

  protected submit(): void {
    const title = this.title().trim();
    if (!title) return;
    this.save.emit({ title, weekday: this.weekday() });
  }
}
