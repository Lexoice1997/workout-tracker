// apps/web/src/features/export-data/ui/export-buttons.ts — скачать всё в JSON (бэкап) или таблицы CSV: тренировки, питание, тело
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { t, TPipe, type TKey } from '@web/shared/i18n';
import { todayLocal } from '@web/shared/lib/local-date';
import { UiButton } from '@web/shared/ui';
import { ExportSource } from '../api/export-source';
import { bodyCsv, exportFileName, mealsCsv, toCsv, type CsvKind, type ExportBundle } from '../model/export';

type Kind = 'json' | CsvKind;

const CSV_KINDS: readonly { readonly kind: CsvKind; readonly label: TKey }[] = [
  { kind: 'workouts', label: 'exportData.csvWorkouts' },
  { kind: 'meals', label: 'exportData.csvMeals' },
  { kind: 'body', label: 'exportData.csvBody' },
];

@Component({
  selector: 'app-export-buttons',
  imports: [UiButton, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex flex-col gap-3">
      <button uiButton="secondary" size="md" type="button" [disabled]="busy() !== null" (click)="run('json')">
        {{ (busy() === 'json' ? 'exportData.collecting' : 'exportData.json') | t }}
      </button>
      <span class="text-xs font-extrabold uppercase tracking-[0.06em] text-muted">{{ 'exportData.csv' | t }}</span>
      <div class="grid grid-cols-3 gap-2">
        @for (c of csvKinds; track c.kind) {
          <button uiButton="secondary" size="md" type="button" class="min-w-0 px-2" [disabled]="busy() !== null" (click)="run(c.kind)">
            <span class="leading-tight">{{ (busy() === c.kind ? 'exportData.collecting' : c.label) | t }}</span>
          </button>
        }
      </div>
      @if (done()) { <p class="text-[13px] text-green-700" role="status">{{ done() }}</p> }
      @if (error()) { <p class="text-[13px] text-red-700" role="alert">{{ error() }}</p> }
    </div>
  `,
})
export class ExportButtons {
  private readonly source = inject(ExportSource);
  protected readonly csvKinds = CSV_KINDS;
  protected readonly busy = signal<Kind | null>(null);
  protected readonly done = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);

  protected async run(kind: Kind): Promise<void> {
    if (this.busy()) return;
    this.busy.set(kind);
    this.done.set(null);
    this.error.set(null);
    try {
      const bundle = await this.source.bundle();
      const file = kind === 'json'
        ? new File([JSON.stringify(bundle, null, 2)], exportFileName('json', todayLocal()), { type: 'application/json' })
        : new File([csvOf(kind, bundle)], exportFileName('csv', todayLocal(), kind), { type: 'text/csv;charset=utf-8' });
      const how = await deliver(file);
      this.done.set(t(how === 'shared' ? 'exportData.shared' : 'exportData.downloaded', { name: file.name }));
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return; // закрыл меню «Поделиться»
      this.error.set(e instanceof Error ? e.message : String(e));
    } finally {
      this.busy.set(null);
    }
  }
}

function csvOf(kind: CsvKind, b: ExportBundle): string {
  switch (kind) {
    case 'workouts': return toCsv(b.workouts);
    case 'meals': return mealsCsv(b.meals, b.water);
    case 'body': return bodyCsv(b.bodyMetrics);
  }
}

/**
 * Телефон: системное «Поделиться» → «Сохранить в Файлы» / Telegram. В PWA на iOS обычное скачивание часто молча не срабатывает.
 * Десктоп: обычное скачивание.
 */
async function deliver(file: File): Promise<'shared' | 'downloaded'> {
  const touch = matchMedia('(pointer: coarse)').matches;
  if (touch && navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file], title: file.name });
    return 'shared';
  }
  const url = URL.createObjectURL(file);
  const a = Object.assign(document.createElement('a'), { href: url, download: file.name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000); // сразу отзывать нельзя: Safari не успевает начать скачивание
  return 'downloaded';
}
