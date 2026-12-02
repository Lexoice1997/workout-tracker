// apps/web/src/pages/report/ui/report.page.ts — «Итоги недели»: цифры недели + разбор от ИИ (что хорошо / подтянуть / план).
// Отчёт один на неделю: открыл страницу — если его ещё нет и есть что разбирать, приложение само попросит ИИ.
import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, type OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { reportWeek, type IsoDate, type WeeklyFacts } from '@tracker/domain';
import { ReportError, WeeklyReportRepository } from '../api/weekly-report.repository';
import type { WeeklyReport } from '../model/weekly-report.types';
import { TPipe, t } from '@web/shared/i18n';
import { formatInt, formatKg, formatWeekRange } from '@web/shared/lib/format';
import { addDays } from '@web/shared/lib/iso-date';
import { todayLocal } from '@web/shared/lib/local-date';

type Status = 'loading' | 'ready' | 'generating' | 'empty' | 'error';

const LABEL = 'text-xs font-extrabold uppercase tracking-[0.06em] text-muted';
const TILE = 'flex flex-col gap-0.5 rounded-[18px] bg-surface px-4 py-3';
const POLL_MS = 5000;
const POLL_TRIES = 8;

@Component({
  selector: 'app-report-page',
  imports: [RouterLink, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mx-auto flex max-w-xl flex-col gap-4">
      <header class="flex items-center gap-3">
        <a routerLink="/profile" [attr.aria-label]="'common.back' | t" class="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface text-ink">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
        </a>
        <div class="flex min-w-0 flex-col">
          <h1 class="font-display text-2xl font-bold">{{ 'report.title' | t }}</h1>
          <span class="text-sm font-semibold text-muted">{{ range(shownWeek()) }}</span>
        </div>
      </header>

      @if (facts(); as f) {
        <section [attr.aria-label]="'report.numbers' | t" class="grid grid-cols-2 gap-2">
          <div class="${TILE}">
            <span class="${LABEL}">{{ 'report.workouts' | t }}</span>
            <span class="font-display text-lg font-bold">{{ f.training.done }}<span class="text-sm font-semibold text-muted"> / {{ f.training.planned }}</span></span>
          </div>
          <div class="${TILE}">
            <span class="${LABEL}">{{ 'report.volume' | t }}</span>
            <span class="font-display text-lg font-bold">{{ int(f.training.volumeKg) }} <span class="text-sm font-semibold text-muted">{{ 'common.kg' | t }}</span></span>
            @if (volumeDelta(f); as d) {
              <span class="text-xs font-bold" [class]="d > 0 ? 'text-good-label' : 'text-warm'">{{ d > 0 ? '+' : '' }}{{ d }}% {{ 'report.vsLastWeek' | t }}</span>
            }
          </div>
          <div class="${TILE}">
            <span class="${LABEL}">{{ 'report.kcal' | t }}</span>
            <span class="font-display text-lg font-bold">{{ f.nutrition.avgKcal !== null ? int(f.nutrition.avgKcal) : '—' }}@if (f.nutrition.kcalTarget) {<span class="text-sm font-semibold text-muted"> / {{ int(f.nutrition.kcalTarget) }}</span>}</span>
            <span class="text-xs font-semibold text-muted">{{ 'report.daysLogged' | t: { n: f.nutrition.daysLogged } }}</span>
          </div>
          <div class="${TILE}">
            <span class="${LABEL}">{{ 'report.protein' | t }}</span>
            <span class="font-display text-lg font-bold">{{ f.nutrition.avgProtein !== null ? int(f.nutrition.avgProtein) : '—' }}@if (f.nutrition.proteinTarget) {<span class="text-sm font-semibold text-muted"> / {{ int(f.nutrition.proteinTarget) }} {{ 'report.g' | t }}</span>}</span>
          </div>
          @if (f.body.weightKg !== null) {
            <div class="${TILE} col-span-2">
              <span class="${LABEL}">{{ 'report.weight' | t }}</span>
              <span class="font-display text-lg font-bold">{{ kg(f.body.weightKg) }} {{ 'common.kg' | t }}
                @if (f.body.weightChangeKg !== null) {
                  <span class="text-sm font-semibold text-muted">({{ f.body.weightChangeKg > 0 ? '+' : '' }}{{ kg(f.body.weightChangeKg) }})</span>
                }
              </span>
            </div>
          }
          @for (pr of f.training.prs; track pr.exercise) {
            <div class="col-span-2 flex items-center gap-3 rounded-[18px] bg-good-bg px-4 py-3">
              <span class="font-extrabold text-good-label" aria-hidden="true">★</span>
              <span class="text-sm font-semibold">{{ 'report.pr' | t: { name: pr.exercise, e1rm: kg(pr.e1rm), prev: kg(pr.prev) } }}</span>
            </div>
          }
        </section>
      }

      @switch (status()) {
        @case ('loading') {
          <div class="h-40 animate-pulse rounded-3xl bg-surface" [attr.aria-label]="'common.loading' | t"></div>
        }
        @case ('generating') {
          <div class="flex items-center gap-3 rounded-3xl bg-surface p-5" role="status">
            <span class="size-5 animate-spin rounded-full border-2 border-track border-t-accent" aria-hidden="true"></span>
            <span class="text-[15px] font-semibold">{{ 'report.writing' | t }}</span>
          </div>
        }
        @case ('empty') {
          <p class="rounded-3xl bg-surface p-5 text-[15px] font-semibold">{{ 'report.empty' | t }}</p>
        }
        @case ('error') {
          <div class="flex flex-col gap-3 rounded-3xl bg-surface p-5">
            <p role="alert" class="text-sm text-red-600">{{ error() }}</p>
            <button type="button" class="h-11 self-start rounded-[14px] bg-surface-2 px-4 font-bold" (click)="retry()">{{ 'common.retry' | t }}</button>
          </div>
        }
        @case ('ready') {
          @if (current(); as r) {
            <p class="rounded-3xl bg-accent p-5 text-[17px] font-bold leading-snug text-on-accent">{{ r.body.summary }}</p>
            @for (block of blocks(r); track block.key) {
              @if (block.items.length) {
                <section class="flex flex-col gap-2" [attr.aria-labelledby]="'rb-' + block.key">
                  <h2 [id]="'rb-' + block.key" class="${LABEL} px-1">{{ block.title }}</h2>
                  <ul class="flex flex-col gap-2">
                    @for (item of block.items; track $index) {
                      <li class="flex items-start gap-3 rounded-[18px] bg-surface p-3.5">
                        <span class="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-extrabold" aria-hidden="true" [class]="block.tone">{{ block.icon }}</span>
                        <span class="text-[15px] font-semibold leading-snug">{{ item }}</span>
                      </li>
                    }
                  </ul>
                </section>
              }
            }
            <p class="px-1 text-xs text-muted">{{ 'report.disclaimer' | t }}</p>
          }
        }
      }

      @if (older().length) {
        <section class="flex flex-col gap-2" aria-labelledby="report-older">
          <h2 id="report-older" class="${LABEL} px-1">{{ 'report.older' | t }}</h2>
          <div class="flex flex-col divide-y divide-line overflow-hidden rounded-[20px] bg-surface">
            @for (r of older(); track r.id) {
              <button type="button" class="flex min-h-14 items-center gap-3 px-4 text-left hover:bg-surface-2" [attr.aria-pressed]="current()?.id === r.id" (click)="show(r)">
                <span class="flex-1 text-[15px] font-semibold">{{ range(r.weekStart) }}</span>
                <span class="text-sm text-muted">{{ r.facts.training.done }} / {{ r.facts.training.planned }}</span>
              </button>
            }
          </div>
        </section>
      }
    </div>
  `,
})
export class ReportPage implements OnInit {
  private readonly repo = inject(WeeklyReportRepository);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly int = (v: number) => formatInt(Math.round(v));
  protected readonly kg = formatKg;

  /** Неделя, о которой отчёт сейчас: в воскресенье вечером — текущая, иначе прошлая */
  private readonly week = signal<IsoDate>(reportWeek(todayLocal(), new Date().getHours()));
  protected readonly status = signal<Status>('loading');
  protected readonly error = signal<string | null>(null);
  protected readonly reports = signal<readonly WeeklyReport[]>([]);
  protected readonly current = signal<WeeklyReport | null>(null);
  /** Цифры недели: показываем сразу, пока ИИ пишет текст */
  private readonly liveFacts = signal<WeeklyFacts | null>(null);

  protected readonly facts = computed(() => this.current()?.facts ?? this.liveFacts());
  protected readonly shownWeek = computed(() => this.current()?.weekStart ?? this.week());
  protected readonly older = computed(() => this.reports().filter((r) => r.weekStart !== this.week()));

  private destroyed = false;

  constructor() {
    this.destroyRef.onDestroy(() => (this.destroyed = true));
  }

  ngOnInit(): void {
    void this.load();
  }

  protected retry(): void {
    void this.load();
  }

  /** Открыть прошлый отчёт из списка; повторный тап — вернуться к текущей неделе */
  protected show(r: WeeklyReport): void {
    if (this.current()?.id === r.id) {
      this.current.set(this.reports().find((x) => x.weekStart === this.week()) ?? null);
      this.status.set(this.current() || !this.liveFacts() ? 'ready' : this.status());
      return;
    }
    this.current.set(r);
    this.status.set('ready');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  private async load(): Promise<void> {
    this.status.set('loading');
    this.error.set(null);
    try {
      const reports = await this.repo.list();
      this.reports.set(reports);
      const ready = reports.find((r) => r.weekStart === this.week());
      if (ready) {
        this.current.set(ready);
        this.status.set('ready');
        return;
      }
      const facts = await this.repo.collectFacts(this.week());
      this.liveFacts.set(facts);
      // нечего разбирать — не тратим запрос к ИИ
      if (facts.training.done === 0 && facts.nutrition.daysLogged === 0) {
        this.status.set('empty');
        return;
      }
      await this.generate(facts);
    } catch (e) {
      this.fail(e);
    }
  }

  private async generate(facts: WeeklyFacts): Promise<void> {
    this.status.set('generating');
    for (let i = 0; i < POLL_TRIES && !this.destroyed; i++) {
      const res = await this.repo.generate(this.week(), facts);
      if (res.status === 'ready') {
        this.current.set(res.report);
        this.reports.update((list) => [res.report, ...list.filter((r) => r.weekStart !== res.report.weekStart)]);
        this.status.set('ready');
        return;
      }
      await new Promise((r) => setTimeout(r, POLL_MS)); // отчёт пишет параллельный вызов — подождём его
    }
    if (!this.destroyed) this.fail(new ReportError('timeout', t('report.timeout')));
  }

  private fail(e: unknown): void {
    this.status.set('error');
    if (e instanceof ReportError) {
      this.error.set(e.code === 'network' ? t('report.offline') : e.code === 'timeout' ? t('report.timeout') : t('report.failed'));
    } else {
      this.error.set(e instanceof Error ? e.message : String(e));
    }
  }

  protected range(start: IsoDate): string {
    return formatWeekRange(start, addDays(start, 6));
  }

  protected volumeDelta(f: WeeklyFacts): number | null {
    const prev = f.training.prevVolumeKg;
    if (!prev || f.training.volumeKg === 0) return null;
    const d = Math.round(((f.training.volumeKg - prev) / prev) * 100);
    return d === 0 ? null : d;
  }

  protected blocks(r: WeeklyReport) {
    return [
      { key: 'good', title: t('report.good'), items: r.body.good, icon: '✓', tone: 'bg-good-bg text-good-label' },
      { key: 'improve', title: t('report.improve'), items: r.body.improve, icon: '!', tone: 'bg-warm-soft text-warm' },
      { key: 'plan', title: t('report.plan'), items: r.body.plan, icon: '→', tone: 'bg-soft text-accent-text' },
    ] as const;
  }
}
