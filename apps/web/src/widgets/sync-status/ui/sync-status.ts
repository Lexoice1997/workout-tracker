// apps/web/src/widgets/sync-status/ui/sync-status.ts — полоска «нет сети / в очереди N / ошибка отправки»
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { WorkoutOutbox } from '@web/entities/workout';
import { Outbox } from '@web/shared/lib/outbox';
import { t, TPipe } from '@web/shared/i18n';

@Component({
  selector: 'app-sync-status',
  imports: [TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  templateUrl: './sync-status.html',
})
export class SyncStatus {
  private readonly workouts = inject(WorkoutOutbox);
  private readonly others = inject(Outbox); // еда и вода

  protected readonly pending = computed(() => this.workouts.pending() + this.others.pending());
  protected readonly lastError = computed(() => this.workouts.lastError() ?? this.others.lastError());
  /** «3 записи» на языке интерфейса */
  protected readonly records = computed(() => t('sync.records', { n: this.pending() }));
  protected readonly state = computed(() => {
    if (!this.workouts.online()) return 'offline';
    if (this.pending() === 0) return 'idle';
    if (this.lastError()) return 'error';
    return this.workouts.syncing() || this.others.syncing() ? 'syncing' : 'pending';
  });

  protected retry(): void {
    this.workouts.retry();
    this.others.retry();
  }
}
