// apps/web/src/features/finish-workout/ui/finish-panel.ts — итог тренировки: кардио + заметка
import { ChangeDetectionStrategy, Component, inject, input, type OnInit, output, signal } from '@angular/core';
import type { Workout } from '@tracker/domain';
import { WorkoutRepository } from '@web/entities/workout';
import { TPipe } from '@web/shared/i18n';
import { UiButton, UiStepper } from '@web/shared/ui';

@Component({
  selector: 'app-finish-panel',
  imports: [TPipe, UiButton, UiStepper],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './finish-panel.html',
})
export class FinishPanel implements OnInit {
  private readonly repo = inject(WorkoutRepository);

  readonly workout = input.required<Workout>();
  readonly logged = input(0);
  readonly total = input(0);
  readonly finished = output<Workout>();

  protected readonly withCardio = signal(true);
  protected readonly minutes = signal(20); // по программе: 15–20 мин дорожки после силовой
  protected readonly note = signal('');
  protected readonly pending = signal(false);
  protected readonly error = signal<string | null>(null);

  ngOnInit(): void { // повторное завершение — подставляем прошлый итог
    const w = this.workout();
    if (w.finishedAt) {
      this.withCardio.set((w.cardioMin ?? 0) > 0);
      if (w.cardioMin) this.minutes.set(w.cardioMin);
      this.note.set(w.note ?? '');
    }
  }

  protected async save(): Promise<void> {
    if (this.pending()) return; // двойной тап
    this.pending.set(true);
    this.error.set(null);
    try {
      const note = this.note().trim();
      const saved = await this.repo.finishWorkout(this.workout().id, {
        cardioMin: this.withCardio() ? this.minutes() : 0,
        note: note === '' ? null : note,
      });
      this.finished.emit(saved);
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : String(e));
    } finally {
      this.pending.set(false);
    }
  }
}
