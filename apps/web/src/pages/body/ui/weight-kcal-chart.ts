// apps/web/src/pages/body/ui/weight-kcal-chart.ts — вес (линия) и калории (столбики) по неделям: работает ли норма.
// Два графика друг под другом с общей осью недель — не две оси Y на одном: так читается без подсказки. Чистый SVG.
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { WeightKcalTrend, WeightKcalWeek } from '@tracker/domain';
import { LOCALE, TPipe, t } from '@web/shared/i18n';
import { formatInt, formatKg } from '@web/shared/lib/format';

const W = 340; // координаты viewBox: SVG тянется на всю ширину карточки
const PAD = { l: 38, r: 8 } as const;
const WEIGHT_H = 96;
const KCAL_H = 76;
const DAY = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short', timeZone: 'UTC' });
const utc = (iso: string) => new Date(`${iso}T00:00:00Z`);

@Component({
  selector: 'app-weight-kcal-chart',
  imports: [TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let tr = trend();
    <section class="flex flex-col gap-3 rounded-2xl border border-stone-200 bg-white p-4" aria-labelledby="wk-title">
      <div class="flex flex-col gap-1">
        <h2 id="wk-title" class="text-[15px] font-semibold">{{ 'weightKcal.title' | t }}</h2>
        <p class="text-[13px] text-stone-600">{{ summary() }}</p>
      </div>

      @if (hasData()) {
        <svg [attr.viewBox]="'0 0 ' + w + ' ' + (weightH + kcalH + 22)" class="block w-full" role="img" [attr.aria-label]="summary()">
          <!-- вес -->
          @for (tk of weightTicks(); track tk) {
            <line [attr.x1]="pad.l" [attr.x2]="w - pad.r" [attr.y1]="wy(tk)" [attr.y2]="wy(tk)" class="stroke-stone-200" stroke-width="1" />
            <text [attr.x]="pad.l - 6" [attr.y]="wy(tk)" text-anchor="end" dominant-baseline="middle" class="fill-stone-500 text-[10px] tabular-nums">{{ kg(tk) }}</text>
          }
          @if (weightLine(); as pts) {
            <polyline [attr.points]="pts" fill="none" class="stroke-accent" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" />
          }
          @for (wk of tr.weeks; track wk.start; let i = $index) {
            @if (wk.weightKg !== null) {
              <circle [attr.cx]="cx(i)" [attr.cy]="wy(wk.weightKg)" r="3.5" class="fill-accent stroke-white" stroke-width="1.5" />
            }
          }

          <!-- калории: столбики, норма пунктиром -->
          <g [attr.transform]="'translate(0 ' + weightH + ')'">
            <text [attr.x]="pad.l - 6" [attr.y]="ky(kcalMax())" text-anchor="end" dominant-baseline="middle" class="fill-stone-500 text-[10px] tabular-nums">{{ int(kcalMax()) }}</text>
            @for (wk of tr.weeks; track wk.start; let i = $index) {
              @if (wk.kcal !== null) {
                <rect [attr.x]="cx(i) - barW() / 2" [attr.y]="ky(wk.kcal)" [attr.width]="barW()" [attr.height]="kcalH - 6 - ky(wk.kcal)"
                      rx="2" class="fill-accent" [attr.opacity]="wk.days >= 4 ? 0.45 : 0.2" />
              }
            }
            @if (target(); as tg) {
              <line [attr.x1]="pad.l" [attr.x2]="w - pad.r" [attr.y1]="ky(tg)" [attr.y2]="ky(tg)" class="stroke-stone-500" stroke-width="1" stroke-dasharray="3 3" />
            }
            <line [attr.x1]="pad.l" [attr.x2]="w - pad.r" [attr.y1]="kcalH - 6" [attr.y2]="kcalH - 6" class="stroke-stone-200" stroke-width="1" />
          </g>

          <!-- недели: первая, середина, текущая -->
          @for (lb of xLabels(); track lb.i) {
            <text [attr.x]="cx(lb.i)" [attr.y]="weightH + kcalH + 14" [attr.text-anchor]="lb.anchor" class="fill-stone-500 text-[10px]">{{ lb.label }}</text>
          }
        </svg>

        <div class="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-stone-500">
          <span class="flex items-center gap-1.5"><svg width="16" height="8" aria-hidden="true"><line x1="0" y1="4" x2="16" y2="4" class="stroke-accent" stroke-width="2" /></svg>{{ 'weightKcal.legendWeight' | t }}</span>
          <span class="flex items-center gap-1.5"><span class="inline-block h-2.5 w-3 rounded-sm bg-accent opacity-45" aria-hidden="true"></span>{{ 'weightKcal.legendKcal' | t }}</span>
          @if (target()) {
            <span class="flex items-center gap-1.5"><svg width="16" height="8" aria-hidden="true"><line x1="0" y1="4" x2="16" y2="4" class="stroke-stone-500" stroke-width="1" stroke-dasharray="3 3" /></svg>{{ 'weightKcal.legendTarget' | t }}</span>
          }
        </div>

        <!-- для скринридера: те же цифры -->
        <table class="sr-only">
          <tr><th>{{ 'weightKcal.week' | t }}</th><th>{{ 'weightKcal.legendWeight' | t }}</th><th>{{ 'weightKcal.legendKcal' | t }}</th></tr>
          @for (wk of tr.weeks; track wk.start) {
            <tr><td>{{ day(wk.start) }}</td><td>{{ wk.weightKg ?? '—' }}</td><td>{{ wk.kcal ?? '—' }}</td></tr>
          }
        </table>
      } @else {
        <p class="rounded-xl bg-stone-50 px-3 py-2.5 text-[13px] text-stone-600">{{ 'weightKcal.empty' | t }}</p>
      }
    </section>
  `,
})
export class WeightKcalChart {
  readonly trend = input.required<WeightKcalTrend>();
  /** Норма ккал из профиля; null — не задана, линии нет */
  readonly target = input<number | null>(null);

  protected readonly w = W;
  protected readonly pad = PAD;
  protected readonly weightH = WEIGHT_H;
  protected readonly kcalH = KCAL_H;
  protected readonly kg = formatKg;
  protected readonly int = formatInt;
  protected readonly day = (iso: string) => DAY.format(utc(iso));

  private readonly weeks = computed(() => this.trend().weeks);
  protected readonly hasData = computed(() => this.weeks().some((w) => w.weightKg !== null || w.kcal !== null));

  private readonly step = computed(() => (W - PAD.l - PAD.r) / Math.max(1, this.weeks().length));
  protected readonly barW = computed(() => Math.max(4, this.step() * 0.6));
  protected cx(i: number): number {
    return PAD.l + this.step() * (i + 0.5);
  }

  /** Шкала веса: от минимума до максимума с полями, не меньше 2 кг — иначе 0,1 кг выглядит обвалом */
  private readonly weightRange = computed(() => {
    const ws = this.weeks().flatMap((w) => (w.weightKg !== null ? [w.weightKg] : []));
    if (!ws.length) return { min: 0, max: 1 };
    const lo = Math.min(...ws);
    const hi = Math.max(...ws);
    const mid = (lo + hi) / 2;
    const half = Math.max(1, (hi - lo) / 2 + 0.5);
    return { min: Math.floor(mid - half), max: Math.ceil(mid + half) };
  });
  protected readonly weightTicks = computed(() => {
    const { min, max } = this.weightRange();
    return max > min ? [min, max] : [min];
  });
  protected wy(kg: number): number {
    const { min, max } = this.weightRange();
    const top = 8;
    const bottom = WEIGHT_H - 10;
    return bottom - ((kg - min) / Math.max(0.1, max - min)) * (bottom - top);
  }
  protected readonly weightLine = computed(() => {
    const pts = this.weeks().flatMap((w, i) => (w.weightKg !== null ? [`${this.cx(i)},${this.wy(w.weightKg)}`] : []));
    return pts.length > 1 ? pts.join(' ') : null;
  });

  /** Верх шкалы ккал — круглое число над максимумом и нормой */
  protected readonly kcalMax = computed(() => {
    const top = Math.max(this.target() ?? 0, ...this.weeks().map((w) => w.kcal ?? 0));
    return Math.max(500, Math.ceil((top * 1.1) / 500) * 500);
  });
  protected ky(kcal: number): number {
    const top = 6;
    const bottom = KCAL_H - 6;
    return bottom - (kcal / this.kcalMax()) * (bottom - top);
  }

  protected readonly xLabels = computed(() => {
    const ws = this.weeks();
    if (!ws.length) return [];
    const at = (i: number, anchor: 'start' | 'middle' | 'end') => ({ i, anchor, label: this.day((ws[i] as WeightKcalWeek).start) });
    return ws.length < 3 ? [at(0, 'start')] : [at(0, 'start'), at(Math.floor(ws.length / 2), 'middle'), at(ws.length - 1, 'end')];
  });

  /** «За 12 недель вес −1,2 кг, в среднем 2 150 ккал в день (норма 2 300)» */
  protected readonly summary = computed(() => {
    const tr = this.trend();
    const parts: string[] = [];
    if (tr.weightDelta !== null) {
      const d = tr.weightDelta;
      parts.push(t('weightKcal.weight', { delta: (d > 0 ? '+' : d < 0 ? '−' : '±') + formatKg(Math.abs(d)) }));
    }
    if (tr.avgKcal !== null) parts.push(t('weightKcal.kcal', { kcal: formatInt(tr.avgKcal) }));
    const tg = this.target();
    if (tr.avgKcal !== null && tg) parts.push(t('weightKcal.target', { kcal: formatInt(tg) }));
    return parts.length ? t('weightKcal.summary', { weeks: tr.weeks.length, text: parts.join(', ') }) : t('weightKcal.hint');
  });
}
