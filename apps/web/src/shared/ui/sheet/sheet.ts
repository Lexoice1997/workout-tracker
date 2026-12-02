// apps/web/src/shared/ui/sheet/sheet.ts — нижняя шторка (bottom sheet) как у таймера отдыха.
// Закрывается по фону, крестику и Esc; фокус — на «Закрыть» при открытии и обратно на кнопку-открывашку при закрытии;
// страница под шторкой не прокручивается. Содержимое — через <ng-content>.
import {
  afterNextRender, ChangeDetectionStrategy, Component, DestroyRef, ElementRef, inject, input, output, viewChild,
} from '@angular/core';
import { TPipe } from '@web/shared/i18n';

let seq = 0;

@Component({
  selector: 'ui-sheet',
  imports: [TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'closed.emit()' },
  template: `
    <div class="fixed inset-0 z-50 flex flex-col justify-end">
      <button type="button" class="sheet-scrim absolute inset-0 bg-scrim" [attr.aria-label]="'common.close' | t" tabindex="-1" (click)="closed.emit()"></button>
      <section role="dialog" aria-modal="true" [attr.aria-labelledby]="titleId"
               class="sheet-panel relative mx-auto flex max-h-[90dvh] w-full max-w-md flex-col gap-3.5 overflow-y-auto overscroll-contain rounded-t-[28px] bg-bg px-5 pt-2.5
                      pb-[max(24px,env(safe-area-inset-bottom))]">
        <span class="h-[5px] w-10 shrink-0 self-center rounded-full bg-track" aria-hidden="true"></span>
        <div class="flex items-center justify-between gap-3">
          <div class="flex min-w-0 items-center gap-1">
            @if (backable()) {
              <button type="button" class="-ml-2 flex size-11 shrink-0 items-center justify-center rounded-full text-ink" [attr.aria-label]="'common.back' | t" (click)="back.emit()">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
              </button>
            }
            <div class="flex min-w-0 flex-col">
              <h2 [id]="titleId" class="truncate font-display text-xl font-bold">{{ title() }}</h2>
              @if (subtitle()) { <span class="truncate text-sm font-semibold text-muted">{{ subtitle() }}</span> }
            </div>
          </div>
          <button #close type="button" class="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface text-ink" [attr.aria-label]="'common.close' | t" (click)="closed.emit()">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </div>
        <ng-content />
      </section>
    </div>
  `,
  styles: `
    .sheet-panel { animation: sheet-up 220ms cubic-bezier(0.2, 0.8, 0.2, 1); }
    .sheet-scrim { animation: sheet-fade 220ms ease-out; }
    @keyframes sheet-up { from { transform: translateY(100%); } }
    @keyframes sheet-fade { from { opacity: 0; } }
    @media (prefers-reduced-motion: reduce) { .sheet-panel, .sheet-scrim { animation: none; } }
  `,
})
export class UiSheet {
  readonly title = input.required<string>();
  readonly subtitle = input<string | null>(null);
  /** Показать «назад» слева от заголовка: шаг внутри шторки */
  readonly backable = input(false);
  readonly closed = output<void>();
  readonly back = output<void>();

  protected readonly titleId = `sheet-title-${++seq}`;
  private readonly close = viewChild.required<ElementRef<HTMLButtonElement>>('close');

  constructor() {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const body = document.body.style;
    const overflow = body.overflow;
    body.overflow = 'hidden'; // страница под шторкой стоит на месте
    afterNextRender(() => this.close().nativeElement.focus({ preventScroll: true }));
    inject(DestroyRef).onDestroy(() => {
      body.overflow = overflow;
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    });
  }
}
