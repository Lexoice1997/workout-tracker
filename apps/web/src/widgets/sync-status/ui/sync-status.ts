// apps/web/src/widgets/sync-status/ui/sync-status.ts — полоска «нет сети / в очереди N / ошибка отправки»
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { WorkoutOutbox } from '@web/entities/workout';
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
          {{ 'sync.offline' | t }}@if (outbox.pending()) { {{ 'sync.offlineQueued' | t: { records: records() } }} }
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
          <span>{{ 'sync.failed' | t: { records: records(), error: outbox.lastError() ?? '' } }}</span>
          <button type="button" class="self-start font-semibold underline" (click)="outbox.retry()">{{ 'common.retry' | t }}</button>
        </div>
      }
    }
  `,
})
export class SyncStatus {
  protected readonly outbox = inject(WorkoutOutbox);
  /** «3 записи» на языке интерфейса */
  protected readonly records = computed(() => t('sync.records', { n: this.outbox.pending() }));
  protected readonly state = computed(() => {
    if (!this.outbox.online()) return 'offline';
    if (this.outbox.pending() === 0) return 'idle';
    if (this.outbox.lastError()) return 'error';
    return this.outbox.syncing() ? 'syncing' : 'pending';
  });
}
