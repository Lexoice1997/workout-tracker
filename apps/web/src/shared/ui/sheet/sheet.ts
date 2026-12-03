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
  templateUrl: './sheet.html',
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
