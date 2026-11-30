// apps/web/src/features/pick-template/ui/template-picker.ts — выбор готовой программы для нового пользователя
import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import type { ProgramTemplate, TemplateLevel } from '@web/entities/program';
import { formatScheme, weekdayShort } from '@web/shared/lib/format';
import { UiButton } from '@web/shared/ui';

const LEVEL: Readonly<Record<TemplateLevel, { readonly label: string; readonly order: number; readonly cls: string }>> = {
  beginner: { label: 'Новичок', order: 0, cls: 'bg-emerald-50 text-emerald-800' },
  intermediate: { label: 'Опыт от года', order: 1, cls: 'bg-accent-soft text-accent-strong' },
  advanced: { label: 'Продвинутый', order: 2, cls: 'bg-amber-50 text-amber-800' },
};

/** 3 → «3 дня», 5 → «5 дней» */
const daysWord = (n: number): string => {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return `${n} день`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${n} дня`;
  return `${n} дней`;
};

@Component({
  selector: 'app-template-picker',
  imports: [UiButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex flex-col gap-4">
      <div class="flex flex-col gap-1">
        <h2 class="text-lg font-semibold">Выбери программу</h2>
        <p class="text-sm text-stone-600">Готовые программы под разный опыт. Упражнения, подходы и дни потом можно поменять.</p>
      </div>

      @if (error(); as e) { <p role="alert" class="text-sm text-red-700">{{ e }}</p> }

      <div class="grid gap-3 lg:grid-cols-2 lg:items-start">
        @for (t of sorted(); track t.id) {
          @let open = expanded() === t.id;
          <article class="flex flex-col gap-3 rounded-2xl border border-stone-200 bg-white p-4" [attr.aria-labelledby]="'tpl-' + t.id">
            <div class="flex items-start justify-between gap-3">
              <h3 [id]="'tpl-' + t.id" class="text-[15px] font-semibold">{{ t.title }}</h3>
              @if (t.level) {
                <span class="shrink-0 rounded-full px-2 py-0.5 text-xs font-medium {{ level[t.level].cls }}">{{ level[t.level].label }}</span>
              }
            </div>
            <p class="text-[13px] text-stone-600">{{ schedule(t) }}</p>
            @if (t.description) { <p class="text-sm text-stone-700">{{ t.description }}</p> }

            @if (open) {
              <div [id]="'tpl-days-' + t.id" class="flex flex-col gap-3 border-t border-stone-100 pt-3">
                @for (d of t.days; track $index) {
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
              <button uiButton size="md" type="button" class="flex-1" [disabled]="pending()" (click)="choose(t.id)">
                {{ pending() && picked() === t.id ? 'Создаю…' : 'Начать' }}
              </button>
              <button uiButton="secondary" size="md" type="button" class="flex-1"
                      [attr.aria-expanded]="open" [attr.aria-controls]="'tpl-days-' + t.id" (click)="toggle(t.id)">
                {{ open ? 'Скрыть' : 'Упражнения' }}
              </button>
            </div>
          </article>
        } @empty {
          <p class="text-sm text-stone-600">Готовых программ пока нет.</p>
        }
      </div>

      <p class="text-[13px] text-stone-600">Есть своя программа?
        <button type="button" class="font-medium text-stone-900 underline underline-offset-4 disabled:opacity-40"
                [disabled]="pending()" (click)="scratch.emit()">Собрать с нуля</button></p>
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
  protected schedule(t: ProgramTemplate): string {
    const days = t.days.map((d) => d.weekday).filter((w): w is number => w !== null);
    const when = days.length === t.days.length ? ` · ${days.map(weekdayShort).join(', ')}` : '';
    return `${daysWord(t.days.length)} в неделю${when}`;
  }

  protected toggle(id: string): void {
    this.expanded.update((cur) => (cur === id ? null : id));
  }

  protected choose(id: string): void {
    this.picked.set(id);
    this.pick.emit(id);
  }
}
