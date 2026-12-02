// apps/web/src/widgets/app-nav/ui/app-nav.ts — три вкладки внизу на телефоне, боковое меню с lg (≥1024px)
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { ProfileSettings } from '@web/entities/profile';
import { SessionStore } from '@web/entities/session';
import { WorkoutOutbox } from '@web/entities/workout';
import { t, TPipe, type TKey } from '@web/shared/i18n';
import { clearDataCaches } from '@web/shared/lib/clear-data-caches';
import { filter, map } from 'rxjs';

interface NavItem {
  readonly path: string;
  readonly label: TKey;
  readonly icon?: string; // d для <path> иконки 24×24 (в боковом меню иконок нет)
  /** Пункт подсвечен и на этих экранах: «Профиль» — и на настройках, истории, прогрессе… */
  readonly match: readonly string[];
}

const DUMBBELL = 'M3 10v4M6 7v10M18 7v10M21 10v4M6 12h12';
const FORK = 'M7 2v8a3 3 0 0 0 6 0V2M10 2v20M17 2c-2 2-2 6 0 8v12';
const PERSON = 'M12 12a4 4 0 1 0 0-8a4 4 0 0 0 0 8zM4 21c1.5-4 4.5-6 8-6s6.5 2 8 6';

/** Телефон: всё, что не тренировка и не питание, — внутри профиля */
const TABS: readonly NavItem[] = [
  { path: '/today', label: 'nav.workout', icon: DUMBBELL, match: ['/today'] },
  { path: '/nutrition', label: 'nav.nutrition', icon: FORK, match: ['/nutrition'] },
  {
    path: '/profile', label: 'nav.profile', icon: PERSON,
    match: ['/profile', '/settings', '/progress', '/history', '/program', '/body'],
  },
];

/** Десктоп: места хватает — все разделы списком */
const SIDE: readonly NavItem[] = [
  { path: '/today', label: 'nav.workout', match: ['/today'] },
  { path: '/nutrition', label: 'nav.nutrition', match: ['/nutrition'] },
  { path: '/progress', label: 'nav.progress', match: ['/progress'] },
  { path: '/history', label: 'nav.history', match: ['/history'] },
  { path: '/program', label: 'nav.program', match: ['/program'] },
  { path: '/body', label: 'nav.body', match: ['/body'] },
  { path: '/profile', label: 'nav.profile', match: ['/profile', '/settings'] },
];

const pathOf = (url: string) => url.split(/[?#]/)[0] ?? '/';

@Component({
  selector: 'app-nav',
  imports: [RouterLink, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <!-- Телефон: фиксированный низ, 3 равные вкладки; у активной — мягкая «пилюля» под иконкой -->
    <nav [attr.aria-label]="'nav.sections' | t"
         class="fixed inset-x-0 bottom-0 z-10 grid grid-cols-3 border-t border-line bg-surface pb-[max(env(safe-area-inset-bottom),var(--tg-safe-area-inset-bottom,0px))] lg:hidden">
      @for (item of tabs; track item.path) {
        <a [routerLink]="item.path" [attr.aria-current]="active(item) ? 'page' : null"
           class="group flex h-[72px] flex-col items-center justify-center gap-1 text-xs font-semibold text-muted
                  aria-[current=page]:font-extrabold aria-[current=page]:text-accent-text">
          <span class="flex h-8 w-16 items-center justify-center rounded-full transition-colors group-aria-[current=page]:bg-soft">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
                 stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path [attr.d]="item.icon" /></svg>
          </span>
          {{ item.label | t }}
        </a>
      }
    </nav>

    <!-- Десктоп: боковое меню -->
    <aside class="hidden w-60 shrink-0 flex-col gap-1 border-r border-line bg-surface px-4 py-6 lg:flex">
      <p class="px-3 pb-5 font-display text-base font-bold">{{ 'nav.brand' | t }}</p>
      <nav [attr.aria-label]="'nav.sections' | t" class="flex flex-col gap-1">
        @for (item of side; track item.path) {
          <a [routerLink]="item.path" [attr.aria-current]="active(item) ? 'page' : null"
             class="flex h-11 items-center rounded-lg px-3 text-[15px] text-ink hover:bg-surface-2
                    aria-[current=page]:bg-soft aria-[current=page]:font-bold aria-[current=page]:text-accent-text">{{ item.label | t }}</a>
        }
      </nav>
      <div class="mt-auto flex flex-col gap-1 px-3 pt-6">
        <p class="truncate text-xs text-muted">{{ session.email() }}</p>
        <button type="button" class="h-11 text-left text-[15px] text-muted hover:text-ink" (click)="signOut()">{{ 'nav.signOut' | t }}</button>
      </div>
    </aside>
  `,
})
export class AppNav {
  protected readonly session = inject(SessionStore);
  private readonly router = inject(Router);
  private readonly outbox = inject(WorkoutOutbox);
  private readonly profile = inject(ProfileSettings);
  protected readonly tabs = TABS;
  protected readonly side = SIDE;

  private readonly path = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map((e) => pathOf(e.urlAfterRedirects)),
    ),
    { initialValue: pathOf(this.router.url) },
  );

  protected active(item: NavItem): boolean {
    const path = this.path();
    return item.match.some((m) => path === m || path.startsWith(`${m}/`));
  }

  protected async signOut(): Promise<void> {
    const n = this.outbox.pending();
    // десктоп: короткий системный confirm уместен; на телефоне выход — в настройках с нормальным подтверждением
    if (n > 0 && !confirm(t('nav.signOutConfirm', { n }))) return;
    await clearDataCaches();
    await this.outbox.clear();
    await this.session.signOut();
    this.profile.reset();
    await this.router.navigateByUrl('/login');
  }
}
