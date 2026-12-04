// apps/web/src/shared/ui/date-picker/date-picker.ts — UI-кит: свой календарь вместо <input type="date">
import {
  afterNextRender, ChangeDetectionStrategy, Component, computed, ElementRef, inject, Injector,
  input, model, signal, viewChild,
} from '@angular/core';
import { dateFormat, LOCALE, t, TPipe } from '../../i18n';
import { weekdayShort } from '../../lib/format';
import { addDays, addMonths, clampIso, isIso, todayLocal, type IsoDate } from '@tracker/domain';
import { firstOfMonth, lastOfMonth, monthWeeks, shiftYm, ymOf, type YearMonth } from './month-grid';

export interface DatePreset {
  readonly label: string;
  readonly value: IsoDate;
}

const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7].map(weekdayShort);
const MONTH_TITLE = new Intl.DateTimeFormat(LOCALE, { month: 'long', year: 'numeric', timeZone: 'UTC' });
const LABEL = dateFormat({ weekday: 'short', day: 'numeric', month: 'long', timeZone: 'UTC' });
const LABEL_YEAR = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const FULL = dateFormat({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const utc = (iso: IsoDate) => new Date(`${iso}T00:00:00Z`);
const cap = (s: string) => s.charAt(0).toLocaleUpperCase(LOCALE) + s.slice(1);

/**
 * <ui-date-picker inputId="bm-date" label="Дата замера" [max]="today" [(value)]="date" />
 * Клавиатура в сетке: ← → день, ↑ ↓ неделя, PageUp/PageDown месяц, Home/End начало/конец недели,
 * Enter/Space выбрать, Esc закрыть.
 */
@Component({
  selector: 'ui-date-picker',
  imports: [TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'relative inline-block',
    '(document:pointerdown)': 'onOutside($event)',
  },
  templateUrl: './date-picker.html',
})
export class UiDatePicker {
  readonly value = model<IsoDate>('');                         // [(value)]="date", '' — не выбрана
  readonly min = input<IsoDate | null>(null);
  readonly max = input<IsoDate | null>(null);
  readonly label = input.required<string>();                // для скринридера
  readonly inputId = input<string | null>(null);            // для <label for="…">
  readonly disabled = input(false);
  readonly placeholder = input(t('ui.datePlaceholder')); // компонент создаётся после загрузки словаря
  /** null — «Сегодня» и «Вчера»; [] — без чипов. Чипы вне min/max скрываются. */
  readonly presets = input<readonly DatePreset[] | null>(null);

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');
  private readonly grid = viewChild<ElementRef<HTMLElement>>('grid');

  protected readonly today = todayLocal();
  protected readonly weekdays = WEEKDAYS;
  protected readonly open = signal(false);
  protected readonly view = signal<YearMonth>(ymOf(this.today));
  protected readonly focused = signal<IsoDate>(this.today); // roving tabindex: в Tab-порядке один день

  protected readonly weeks = computed(() => monthWeeks(this.view()));
  protected readonly title = computed(() => cap(MONTH_TITLE.format(utc(firstOfMonth(this.view())))).replace(' г.', ''));
  protected readonly canPrev = computed(() => this.min() === null || lastOfMonth(shiftYm(this.view(), -1)) >= this.min()!);
  protected readonly canNext = computed(() => this.max() === null || firstOfMonth(shiftYm(this.view(), 1)) <= this.max()!);

  protected readonly chips = computed<readonly DatePreset[]>(() => {
    const list = this.presets() ?? [
      { label: t('ui.today'), value: this.today },
      { label: t('ui.yesterday'), value: addDays(this.today, -1) },
    ];
    return list.filter((p) => !this.isOff(p.value));
  });

  protected short(iso: IsoDate): string {
    // текущий год — «вс, 8 ноября», другой — «1 мая 2027»: чтобы дедлайн не путался с этим годом
    return iso.slice(0, 4) === this.today.slice(0, 4) ? LABEL.format(utc(iso)) : LABEL_YEAR.format(utc(iso)).replace(' г.', '');
  }

  protected full(iso: IsoDate): string {
    return FULL.format(utc(iso)).replace(' г.', '');
  }

  protected isOff(iso: IsoDate): boolean {
    const min = this.min();
    const max = this.max();
    return (min !== null && iso < min) || (max !== null && iso > max);
  }

  protected dayClass(d: IsoDate): string {
    if (d === this.value()) return 'bg-accent font-semibold text-white';
    if (d === this.today) return 'font-semibold text-accent ring-1 ring-inset ring-accent/40 hover:bg-bg';
    return 'text-ink hover:bg-bg';
  }

  protected toggle(): void {
    if (this.open()) return this.close(false);
    const v = this.value();
    const start = clampIso(isIso(v) ? v : this.today, this.min(), this.max());
    this.focused.set(start);
    this.view.set(ymOf(start));
    this.open.set(true);
    this.focusDay(); // фокус сразу в сетку: можно листать стрелками
  }

  close(returnFocus: boolean): void {
    this.open.set(false);
    if (returnFocus) this.trigger().nativeElement.focus();
  }

  protected pick(iso: IsoDate): void {
    if (this.isOff(iso)) return;
    this.value.set(iso);
    this.close(true);
  }

  protected move(months: number): void {
    this.view.update((v) => shiftYm(v, months));
    // фокусная дата едет вместе с месяцем, иначе Tab в сетку уведёт на невидимый день
    this.focused.set(clampIso(addMonths(this.focused(), months), this.min(), this.max()));
  }

  protected onKey(e: KeyboardEvent): void {
    const f = this.focused();
    const wd = (new Date(`${f}T00:00:00Z`).getUTCDay() + 6) % 7;
    const next: Record<string, () => IsoDate> = {
      ArrowLeft: () => addDays(f, -1),
      ArrowRight: () => addDays(f, 1),
      ArrowUp: () => addDays(f, -7),
      ArrowDown: () => addDays(f, 7),
      PageUp: () => addMonths(f, -1),
      PageDown: () => addMonths(f, 1),
      Home: () => addDays(f, -wd),
      End: () => addDays(f, 6 - wd),
    };
    const go = next[e.key];
    if (!go) return; // Enter/Space нажимают кнопку сами
    e.preventDefault();
    const to = clampIso(go(), this.min(), this.max());
    this.focused.set(to);
    this.view.set(ymOf(to));
    this.focusDay();
  }

  protected onOutside(e: PointerEvent): void {
    if (this.open() && !this.host.nativeElement.contains(e.target as Node)) this.close(false);
  }

  /** После перерисовки (zoneless — асинхронно) поставить фокус на focused-день */
  private focusDay(): void {
    afterNextRender(
      () => this.grid()?.nativeElement.querySelector<HTMLButtonElement>(`[data-date="${this.focused()}"]`)?.focus(),
      { injector: this.injector },
    );
  }
}
