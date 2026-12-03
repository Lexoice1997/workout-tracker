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

const POLL_MS = 5000;
const POLL_TRIES = 8;

@Component({
  selector: 'app-report-page',
  imports: [RouterLink, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './report.page.html',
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
