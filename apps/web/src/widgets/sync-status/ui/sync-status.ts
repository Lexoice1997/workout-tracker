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
  template: `
    @switch (state()) {
      @case ('offline') {
        <p role="status" class="mb-4 flex items-center gap-2 rounded-xl bg-stone-900 px-3 py-2 text-[13px] text-white">
          <span class="size-2 shrink-0 rounded-full bg-amber-400" aria-hidden="true"></span>
          {{ 'sync.offline' | t }}@if (pending()) { {{ 'sync.offlineQueued' | t: { records: records() } }} }
        </p>
      }
      @case ('syncing') {
        <p role="status" class="mb-4 rounded-xl bg-accent-soft px-3 py-2 text-[13px] text-accent-strong">{{ 'sync.sending' | t: { records: records() } }}</p>
      }
      @case ('pending') {
        <p role="status" class="mb-4 rounded-xl bg-accent-soft px-3 py-2 text-[13px] text-accent-strong">{{ 'sync.queued' | t: { records: records() } }}</p>
      }
      @case ('error') {
        <div role="alert" class="mb-4 flex flex-col gap-1.5 rounded-xl bg-red-50 px-3 py-2 text-[13px] text-red-900">
          <span>{{ 'sync.failed' | t: { records: records(), error: lastError() ?? '' } }}</span>
          <button type="button" class="self-start font-semibold underline" (click)="retry()">{{ 'common.retry' | t }}</button>
        </div>
      }
    }
  `,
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
