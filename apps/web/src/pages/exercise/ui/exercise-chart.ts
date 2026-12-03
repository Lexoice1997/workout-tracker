// apps/web/src/pages/exercise/ui/exercise-chart.ts — линия показателя по тренировкам; тап по точке — её значение сверху.
// Ось X — время (не порядковый номер): перерыв в тренировках виден как разрыв. Чистый SVG.
import { ChangeDetectionStrategy, Component, computed, effect, input, signal } from '@angular/core';
import type { SeriesPoint } from '@tracker/domain';
import { TPipe } from '@web/shared/i18n';
import { formatDateLabel, formatInt, formatKg } from '@web/shared/lib/format';

const W = 340;
const H = 150;
const PAD = { l: 40, r: 10, t: 12, b: 22 } as const;
const day = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / 86_400_000;

@Component({
  selector: 'app-exercise-chart',
  imports: [TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './exercise-chart.html',
})
export class ExerciseChart {
  readonly points = input.required<readonly SeriesPoint[]>();
  readonly unit = input.required<string>();
  /** Подпись для таблицы скринридера */
  readonly label = input<string>('');
  /** Килограммы с десятыми (вес, e1RM) или целые (объём, повторы) */
  readonly decimals = input(true);

  protected readonly w = W;
  protected readonly h = H;
  protected readonly pad = PAD;
  protected readonly date = formatDateLabel;
  protected readonly selected = signal(0);

  constructor() {
    // новый набор точек (сменили показатель/период) — выделяем последнюю
    effect(() => this.selected.set(Math.max(0, this.points().length - 1)));
  }

  protected readonly current = computed(() => this.points()[this.selected()] ?? null);

  protected value(n: number): string {
    return this.decimals() ? formatKg(n) : formatInt(n);
  }

  private readonly domainX = computed(() => {
    const p = this.points();
    const a = day(p.at(0)?.date ?? '1970-01-01');
    const b = day(p.at(-1)?.date ?? '1970-01-01');
    return { a, b: b > a ? b : a + 1 };
  });

  /** Шкала Y от минимума до максимума с полями: рост на 2,5 кг должен быть заметен */
  private readonly domainY = computed(() => {
    const vs = this.points().map((p) => p.value);
    if (!vs.length) return { min: 0, max: 1 };
    const lo = Math.min(...vs);
    const hi = Math.max(...vs);
    const padY = Math.max((hi - lo) * 0.15, hi * 0.02, 1);
    return { min: Math.max(0, lo - padY), max: hi + padY };
  });

  protected readonly ticks = computed(() => {
    const { min, max } = this.domainY();
    const vs = this.points().map((p) => p.value);
    const lo = Math.min(...vs);
    const hi = Math.max(...vs);
    return lo === hi ? [lo] : [lo, hi].filter((v) => v >= min && v <= max);
  });

  protected x(iso: string): number {
    const { a, b } = this.domainX();
    return PAD.l + ((day(iso) - a) / (b - a)) * (W - PAD.l - PAD.r);
  }

  protected y(v: number): number {
    const { min, max } = this.domainY();
    return H - PAD.b - ((v - min) / (max - min)) * (H - PAD.t - PAD.b);
  }

  protected readonly line = computed(() => this.points().map((p) => `${this.x(p.date)},${this.y(p.value)}`).join(' '));

  protected readonly zones = computed(() => {
    const xs = this.points().map((p) => this.x(p.date));
    return xs.map((cx, i) => {
      const left = i === 0 ? 0 : (cx + (xs[i - 1] as number)) / 2;
      const right = i === xs.length - 1 ? W : (cx + (xs[i + 1] as number)) / 2;
      return { i, x: left, w: Math.max(1, right - left) };
    });
  });

  protected readonly first = computed(() => this.points().at(0)?.date ?? '');
  protected readonly last = computed(() => this.points().at(-1)?.date ?? '');
}
