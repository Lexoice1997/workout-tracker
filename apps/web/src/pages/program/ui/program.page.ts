// apps/web/src/pages/program/ui/program.page.ts — полный редактор: цикл, дни, упражнения, порядок
import { afterNextRender, ChangeDetectionStrategy, Component, computed, inject, Injector, input, type OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { cycleWeek } from '@tracker/domain';
import { ProgramRepository, SupabaseProgramRepository, type ProgramSlot } from '@web/entities/program';
import { ExercisePicker } from '@web/features/add-exercise';
import { CycleForm } from '@web/features/edit-cycle';
import { DayForm } from '@web/features/edit-day';
import { SlotForm } from '@web/features/edit-slot';
import { TemplatePicker } from '@web/features/pick-template';
import { LOCALE, t, TPipe } from '@web/shared/i18n';
import { formatKg, formatScheme, weekdayShort } from '@web/shared/lib/format';
import { todayLocal } from '@web/shared/lib/local-date';
import { UiButton, UiSheet } from '@web/shared/ui';
import { ProgramStore } from '../model/program.store';
import { ExerciseThumb } from '@web/entities/exercise';

const LONG = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'long', timeZone: 'UTC' });
const LINK = 'h-9 shrink-0 text-sm font-medium text-stone-700 underline-offset-4 hover:underline disabled:opacity-40';
const ARROW = 'flex size-11 items-center justify-center rounded-xl border border-stone-300 bg-white text-stone-700 disabled:opacity-30';

@Component({
  selector: 'app-program-page',
  imports: [CycleForm, DayForm, ExercisePicker, RouterLink, SlotForm, TemplatePicker, TPipe, UiButton, UiSheet, ExerciseThumb],
  providers: [ProgramStore, { provide: ProgramRepository, useClass: SupabaseProgramRepository }],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './program.page.html',
})
export class ProgramPage implements OnInit {
  protected readonly store = inject(ProgramStore);
  private readonly injector = inject(Injector);
  /** Форма слота, для которой открыт выбор упражнения (шторка одна на страницу) */
  protected readonly picking = signal<SlotForm | null>(null);
  /** Старт цикла новой программы — сегодня */
  protected readonly today = todayLocal();

  /** ?slot=<id> — открыть слот сразу (ссылка «Настроить» из карточки упражнения) */
  readonly slot = input<string>();

  protected readonly weekday = weekdayShort;
  protected readonly link = LINK;
  protected readonly arrow = ARROW;

  protected readonly dayList = computed(() => this.store.program()?.days.map((d) => d.day) ?? []);

  protected readonly cycleText = computed(() => {
    const p = this.store.program();
    if (!p?.cycleStart) return [t('program.cycleInfo.noStart'), t('program.cycleInfo.deload', { n: p?.deloadEvery ?? 6 })].join(' · ');
    const w = cycleWeek(p.cycleStart, todayLocal());
    const inCycle = w > 0 ? ((w - 1) % p.deloadEvery) + 1 : null;
    const start = LONG.format(new Date(`${p.cycleStart}T00:00:00Z`));
    return [
      t('program.cycleInfo.since', { date: start }),
      t('program.cycleInfo.deload', { n: p.deloadEvery }),
      inCycle ? t('program.cycleInfo.now', { week: inCycle, n: p.deloadEvery }) : t('program.cycleInfo.notStarted'),
    ].join(' · ');
  });

  async ngOnInit(): Promise<void> {
    const slot = this.slot();
    await this.store.load(slot);
    if (!slot || this.store.editing() !== slot) return;
    afterNextRender(
      () => document.getElementById(`slot-${slot}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' }),
      { injector: this.injector },
    );
  }

  /** «4 × 8–10 · старт 72,5 кг · шаг 2,5» */
  protected details(s: ProgramSlot): string {
    const parts = [formatScheme(s.sets, s.repMin, s.repMax)];
    if (s.startKg !== null) parts.push(t('program.slotInfo.start', { kg: formatKg(s.startKg) }));
    parts.push(s.stepKg === null ? t('program.slotInfo.repsProgression') : t('program.slotInfo.step', { kg: formatKg(s.stepKg) }));
    return parts.join(' · ');
  }
}
