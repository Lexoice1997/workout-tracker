// apps/web/src/features/pick-template/ui/template-picker.ts — выбор готовой программы для нового пользователя
import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import type { ProgramTemplate, TemplateLevel } from '@web/entities/program';
import { t, TPipe, type TKey } from '@web/shared/i18n';
import { formatScheme, weekdayShort } from '@web/shared/lib/format';
import { UiButton } from '@web/shared/ui';

/** label — ключ словаря, переводится в шаблоне */
const LEVEL: Readonly<Record<TemplateLevel, { readonly label: TKey; readonly order: number; readonly cls: string }>> = {
  beginner: { label: 'templates.beginner', order: 0, cls: 'bg-emerald-50 text-emerald-800' },
  intermediate: { label: 'templates.intermediate', order: 1, cls: 'bg-accent-soft text-accent-strong' },
  advanced: { label: 'templates.advanced', order: 2, cls: 'bg-amber-50 text-amber-800' },
};

@Component({
  selector: 'app-template-picker',
  imports: [TPipe, UiButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './template-picker.html',
})
export class TemplatePicker {
  readonly templates = input.required<readonly ProgramTemplate[]>();
  readonly pending = input(false);
  readonly error = input<string | null>(null);

  readonly pick = output<string>();
  readonly scratch = output<void>();

  protected readonly level = LEVEL;
  protected readonly weekday = weekdayShort;
  protected readonly scheme = formatScheme;

  protected readonly expanded = signal<string | null>(null);
  protected readonly picked = signal<string | null>(null);

  /** Сначала для новичков, внутри уровня — по числу дней */
  protected readonly sorted = computed(() =>
    [...this.templates()].sort(
      (a, b) => (a.level ? LEVEL[a.level].order : 9) - (b.level ? LEVEL[b.level].order : 9) || a.days.length - b.days.length,
    ),
  );

  /** «3 дня в неделю · Пн, Ср, Пт» */
  protected schedule(tpl: ProgramTemplate): string {
    const days = tpl.days.map((d) => d.weekday).filter((w): w is number => w !== null);
    const when = days.length === tpl.days.length ? ` · ${days.map(weekdayShort).join(', ')}` : '';
    return `${t('templates.daysPerWeek', { n: tpl.days.length })}${when}`;
  }

  protected toggle(id: string): void {
    this.expanded.update((cur) => (cur === id ? null : id));
  }

  protected choose(id: string): void {
    this.picked.set(id);
    this.pick.emit(id);
  }
}
