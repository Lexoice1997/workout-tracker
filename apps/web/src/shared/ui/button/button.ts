// apps/web/src/shared/ui/button/button.ts — UI-кит: кнопка как атрибут на нативном <button>/<a>
import { computed, Directive, input } from '@angular/core';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'md' | 'lg';

const BASE =
  'inline-flex items-center justify-center gap-2 font-bold transition ' +
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ' +
  'disabled:pointer-events-none disabled:opacity-50';

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-accent text-on-accent font-extrabold hover:brightness-95 active:brightness-90',
  secondary: 'border border-stone-300 bg-surface text-ink hover:bg-surface-2', // рамка: кнопка видна и на карточке, и на фоне
  ghost: 'text-ink hover:bg-surface-2',
  danger: 'border border-stone-300 bg-surface text-red-600 hover:bg-surface-2',
};

const SIZES: Record<ButtonSize, string> = {
  md: 'h-11 px-4 text-[15px] rounded-[14px]', // 44 px — минимум под палец
  lg: 'h-[58px] px-5 text-lg rounded-[18px]', // главная кнопка экрана — крупно, для зала
};

/**
 * <button uiButton>Готово</button>
 * <button uiButton="secondary" size="md">Отмена</button>
 */
@Directive({
  selector: 'button[uiButton], a[uiButton]',
  host: { '[class]': 'classes()' }, // сливается со статическим class="" на элементе
})
export class UiButton {
  /** uiButton без значения = '' → primary */
  readonly variant = input<ButtonVariant, ButtonVariant | ''>('primary', {
    alias: 'uiButton',
    transform: (v) => v || 'primary',
  });
  readonly size = input<ButtonSize>('lg');

  protected readonly classes = computed(() => `${BASE} ${VARIANTS[this.variant()]} ${SIZES[this.size()]}`);
}
