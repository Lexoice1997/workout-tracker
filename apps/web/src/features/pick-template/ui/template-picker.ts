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
  template: `
    <div class="flex flex-col gap-4">
      <div class="flex flex-col gap-1">
        <h2 class="text-lg font-semibold">{{ 'templates.title' | t }}</h2>
        <p class="text-sm text-stone-600">{{ 'templates.hint' | t }}</p>
      </div>

      @if (error(); as e) { <p role="alert" class="text-sm text-red-700">{{ e }}</p> }

      <div class="grid gap-3 lg:grid-cols-2 lg:items-start">
        @for (tpl of sorted(); track tpl.id) {
          @let open = expanded() === tpl.id;
          <article class="flex flex-col gap-3 rounded-2xl border border-stone-200 bg-white p-4" [attr.aria-labelledby]="'tpl-' + tpl.id">
            <div class="flex items-start justify-between gap-3">
              <h3 [id]="'tpl-' + tpl.id" class="text-[15px] font-semibold">{{ tpl.title }}</h3>
              @if (tpl.level) {
                <span class="shrink-0 rounded-full px-2 py-0.5 text-xs font-medium {{ level[tpl.level].cls }}">{{ level[tpl.level].label | t }}</span>
              }
            </div>
            <p class="text-[13px] text-stone-600">{{ schedule(tpl) }}</p>
            @if (tpl.description) { <p class="text-sm text-stone-700">{{ tpl.description }}</p> }

            @if (open) {
              <div [id]="'tpl-days-' + tpl.id" class="flex flex-col gap-3 border-t border-stone-100 pt-3">
                @for (d of tpl.days; track $index) {
                  <section class="flex flex-col gap-1">
                    <h4 class="text-[13px] font-semibold">{{ d.title }}@if (d.weekday) { <span class="font-normal text-stone-500"> · {{ weekday(d.weekday) }}</span> }</h4>
                    <ul class="flex flex-col gap-0.5">
                      @for (e of d.exercises; track $index) {
                        <li class="flex justify-between gap-3 text-[13px] text-stone-700">
                          <span>{{ e.name }}</span>
                          <span class="shrink-0 tabular-nums text-stone-500">{{ scheme(e.sets, e.repMin, e.repMax) }}</span>
                        </li>
                      }
                    </ul>
                  </section>
                }
              </div>
            }

            <div class="flex gap-2">
              <button uiButton size="md" type="button" class="flex-1" [disabled]="pending()" (click)="choose(tpl.id)">
                {{ (pending() && picked() === tpl.id ? 'templates.creating' : 'templates.start') | t }}
              </button>
              <button uiButton="secondary" size="md" type="button" class="flex-1"
                      [attr.aria-expanded]="open" [attr.aria-controls]="'tpl-days-' + tpl.id" (click)="toggle(tpl.id)">
                {{ (open ? 'templates.hide' : 'templates.exercises') | t }}
              </button>
            </div>
          </article>
        } @empty {
          <p class="text-sm text-stone-600">{{ 'templates.empty' | t }}</p>
        }
      </div>

      <p class="text-[13px] text-stone-600">{{ 'templates.haveOwn' | t }}
        <button type="button" class="font-medium text-stone-900 underline underline-offset-4 disabled:opacity-40"
                [disabled]="pending()" (click)="scratch.emit()">{{ 'templates.fromScratch' | t }}</button></p>
    </div>
  `,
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
