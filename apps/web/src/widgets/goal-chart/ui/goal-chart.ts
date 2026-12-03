// apps/web/src/widgets/goal-chart/ui/goal-chart.ts — e1RM по неделям, цель, нужная траектория, разгрузки. Чистый SVG.
import {
  afterNextRender, ChangeDetectionStrategy, Component, computed, DestroyRef, ElementRef, inject, input, signal,
} from '@angular/core';
import type { GoalChartModel } from '@tracker/domain';
import { LOCALE, TPipe, t } from '@web/shared/i18n';
import { formatKg } from '@web/shared/lib/format';

const H = 148;
const PAD = { l: 34, r: 10, t: 14, b: 22 } as const;
const WEEK_MS = 7 * 86_400_000;
const MONTH = new Intl.DateTimeFormat(LOCALE, { month: 'short', timeZone: 'UTC' });
const DAY = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short', timeZone: 'UTC' });
const utc = (iso: string) => new Date(`${iso}T00:00:00Z`);
const kg = (v: number) => formatKg(Math.round(v));

@Component({
  selector: 'app-goal-chart',
  imports: [TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'relative block' },
  templateUrl: './goal-chart.html',
})
export class GoalChart {
  readonly model = input.required<GoalChartModel>();
  readonly label = input.required<string>();

  protected readonly h = H;
  protected readonly pad = PAD;
  protected readonly width = signal(320);
  protected readonly hoverIdx = signal<number | null>(null);

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  constructor() {
    const destroyRef = inject(DestroyRef);
    // ширина = ширине карточки: на телефоне ~320, на десктопе в 2 колонки ~420
    afterNextRender(() => {
      const ro = new ResizeObserver(([e]) => e && this.width.set(Math.max(240, Math.floor(e.contentRect.width))));
      ro.observe(this.host.nativeElement);
      destroyRef.onDestroy(() => ro.disconnect());
    });
  }

  private readonly span = computed(() => {
    const m = this.model();
    return { from: Date.parse(m.from), ms: Math.max(Date.parse(m.to) - Date.parse(m.from), WEEK_MS) };
  });

  protected x(iso: string): number {
    const { from, ms } = this.span();
    return PAD.l + ((Date.parse(iso) - from) / ms) * (this.width() - PAD.l - PAD.r);
  }

  protected y(v: number): number {
    const m = this.model();
    return PAD.t + ((m.yMax - v) / (m.yMax - m.yMin || 1)) * (H - PAD.t - PAD.b);
  }

  protected readonly weekW = computed(() => (WEEK_MS / this.span().ms) * (this.width() - PAD.l - PAD.r));

  protected readonly line = computed(() => this.model().points.map((p) => `${this.x(p.week)},${this.y(p.e1rm)}`).join(' '));

  /** Подписи месяцев; слишком близкие к краям прячем, чтобы не налезали на ось Y */
  protected readonly monthTicks = computed(() =>
    this.model()
      .months.map((iso) => ({ iso, x: this.x(iso), label: MONTH.format(utc(iso)).replace('.', '') }))
      .filter((t) => t.x > PAD.l + 12 && t.x < this.width() - PAD.r - 12),
  );

  protected readonly hover = computed(() => {
    const i = this.hoverIdx();
    const p = i === null ? undefined : this.model().points[i];
    if (!p || i === null) return null;
    const x = this.x(p.week);
    // тултип не вылезает за карточку
    const left = Math.min(Math.max(x, 90), this.width() - 90);
    return { i, x, left, date: DAY.format(utc(p.week)).replace('.', ''), value: formatKg(p.e1rm) };
  });

  protected readonly summary = computed(() => {
    const m = this.model();
    const first = m.points[0];
    const last = m.points.at(-1);
    const name = this.label();
    const target = kg(m.target);
    return first && last
      ? t('goalChart.summary', { name, target, now: kg(last.e1rm), was: kg(first.e1rm), weeks: m.points.length })
      : t('goalChart.summaryEmpty', { name, target });
  });

  protected kgLabel = kg;
  protected day(iso: string): string {
    return DAY.format(utc(iso));
  }

  protected onMove(e: PointerEvent): void {
    const pts = this.model().points;
    if (!pts.length) return;
    const svg = (e.currentTarget as SVGElement).ownerSVGElement;
    const px = e.clientX - (svg?.getBoundingClientRect().left ?? 0);
    let best = 0;
    for (let i = 1; i < pts.length; i++) {
      if (Math.abs(this.x(pts[i]!.week) - px) < Math.abs(this.x(pts[best]!.week) - px)) best = i;
    }
    this.hoverIdx.set(best);
  }
}
