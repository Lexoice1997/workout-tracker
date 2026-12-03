// apps/web/src/shared/ui/number-input/number-input.ts — UI-кит: число с запятой + кнопки ± шаг
import { ChangeDetectionStrategy, Component, effect, input, model, signal } from '@angular/core';
import { TPipe } from '@web/shared/i18n';
import { hapticSelection } from '@web/shared/lib/telegram';

/** «72,5» и «72.5» → 72.5; мусор → null */
export function parseDecimal(raw: string): number | null {
  const s = raw.trim().replace(',', '.');
  if (s === '') return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

const format = (v: number | null): string => (v === null ? '' : String(v).replace('.', ','));

@Component({
  selector: 'ui-number-input',
  imports: [TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './number-input.html',
})
export class UiNumberInput {
  readonly value = model<number | null>(null);
  readonly step = input(1);
  readonly min = input(0);
  readonly label = input.required<string>();
  readonly inputId = input<string | null>(null); // для <label for="…">
  readonly placeholder = input('—');

  /** Текст в поле отдельно от числа: можно набирать «72,» не теряя запятую */
  protected readonly text = signal('');
  protected readonly format = format;

  constructor() {
    // внешнее изменение value (кнопки, init стора) → обновить текст, если он означает другое число
    effect(() => {
      const v = this.value();
      if (parseDecimal(this.text()) !== v) this.text.set(format(v));
    });
  }

  protected onInput(e: Event): void {
    const raw = (e.target as HTMLInputElement).value;
    this.text.set(raw);
    const n = parseDecimal(raw);
    if (n === null && raw.trim() !== '') return; // недописанное «7,» — не трогаем value
    this.value.set(n === null ? null : Math.max(this.min(), n));
  }

  protected change(delta: number): void {
    hapticSelection(); // в Telegram — лёгкая вибрация
    const next = Number(((this.value() ?? 0) + delta).toFixed(2));
    this.value.set(Math.max(this.min(), next));
  }
}
