// apps/web/src/pages/exercise/ui/muscle-map.ts — схема тела спереди и сзади: основная группа — акцентом, вспомогательные — бледнее.
// Своя стилизованная схема из простых фигур (не чужая анатомическая картинка) — легко красится токенами в обеих темах.
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { Muscle } from '@tracker/domain';
import type { BodyPart } from '@web/entities/exercise';
import { TPipe } from '@web/shared/i18n';

type Shape =
  | { readonly kind: 'ellipse'; readonly cx: number; readonly cy: number; readonly rx: number; readonly ry: number }
  | { readonly kind: 'rect'; readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly r: number };

interface Region { readonly part: BodyPart; readonly shapes: readonly Shape[] }

const e = (cx: number, cy: number, rx: number, ry: number): Shape => ({ kind: 'ellipse', cx, cy, rx, ry });
const r = (x: number, y: number, w: number, h: number, rr: number): Shape => ({ kind: 'rect', x, y, w, h, r: rr });
/** Пара по бокам от оси x = 50 */
const pairE = (dx: number, cy: number, rx: number, ry: number) => [e(50 - dx, cy, rx, ry), e(50 + dx, cy, rx, ry)];
const pairR = (x: number, y: number, w: number, h: number, rr: number) => [r(x, y, w, h, rr), r(100 - x - w, y, w, h, rr)];

/** Не мышцы: голова, кисти, таз, колени, стопы — каркас фигуры */
const BASE: readonly Shape[] = [
  e(50, 15, 9, 10), r(45, 24, 10, 7, 3),
  ...pairE(32, 96, 3.5, 4.5), r(37, 84, 26, 13, 6), ...pairE(8, 136, 5, 4), ...pairE(8, 172, 6, 3.5),
];

const FRONT: readonly Region[] = [
  { part: 'shoulders', shapes: pairE(20, 39, 8, 7) },
  { part: 'chest', shapes: pairR(34, 34, 15, 15, 6) },
  { part: 'biceps', shapes: pairE(26, 56, 5, 10) },
  { part: 'forearms', shapes: pairE(30, 78, 4.5, 11) },
  { part: 'core', shapes: [r(38, 51, 24, 32, 7)] },
  { part: 'quads', shapes: pairR(36, 98, 12, 34, 6) },
  { part: 'calves', shapes: pairE(8, 153, 5, 14) },
];

const BACK: readonly Region[] = [
  { part: 'shoulders', shapes: pairE(20, 39, 8, 7) },
  { part: 'back', shapes: [r(35, 33, 30, 40, 9), r(40, 72, 20, 11, 4)] },
  { part: 'triceps', shapes: pairE(26, 56, 5, 10) },
  { part: 'forearms', shapes: pairE(30, 78, 4.5, 11) },
  { part: 'glutes', shapes: pairE(7, 92, 7.5, 8) },
  { part: 'hamstrings', shapes: pairR(36, 101, 12, 31, 6) },
  { part: 'calves', shapes: pairE(8, 153, 6, 14) },
];

@Component({
  selector: 'app-muscle-map',
  imports: [TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex gap-2" role="img" [attr.aria-label]="label()">
      @for (side of sides; track side.key) {
        <figure class="flex flex-col items-center gap-1">
          <svg viewBox="14 2 72 176" class="h-40 w-auto" aria-hidden="true">
            @for (s of base; track $index) {
              @switch (s.kind) {
                @case ('ellipse') { <ellipse [attr.cx]="s.cx" [attr.cy]="s.cy" [attr.rx]="s.rx" [attr.ry]="s.ry" class="fill-stone-300" /> }
                @case ('rect') { <rect [attr.x]="s.x" [attr.y]="s.y" [attr.width]="s.w" [attr.height]="s.h" [attr.rx]="s.r" class="fill-stone-300" /> }
              }
            }
            @for (reg of side.regions; track reg.part) {
              @let cls = fill(reg.part);
              @for (s of reg.shapes; track $index) {
                @switch (s.kind) {
                  @case ('ellipse') { <ellipse [attr.cx]="s.cx" [attr.cy]="s.cy" [attr.rx]="s.rx" [attr.ry]="s.ry" [attr.class]="cls" /> }
                  @case ('rect') { <rect [attr.x]="s.x" [attr.y]="s.y" [attr.width]="s.w" [attr.height]="s.h" [attr.rx]="s.r" [attr.class]="cls" /> }
                }
              }
            }
          </svg>
          <figcaption class="text-[11px] font-semibold text-muted">{{ side.key | t }}</figcaption>
        </figure>
      }
    </div>
  `,
})
export class MuscleMap {
  readonly primary = input<Muscle | null>(null);
  readonly secondary = input<readonly BodyPart[]>([]);
  /** Текст для скринридера — то же, что написано рядом словами */
  readonly label = input<string>('');

  protected readonly base = BASE;
  protected readonly sides = [
    { key: 'exercise.front', regions: FRONT },
    { key: 'exercise.rear', regions: BACK },
  ] as const;

  private readonly secondarySet = computed(() => new Set(this.secondary()));

  protected fill(part: BodyPart): string {
    if (part === this.primary()) return 'fill-accent';
    if (this.secondarySet().has(part)) return 'fill-accent opacity-40';
    return 'fill-stone-200';
  }
}
