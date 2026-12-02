// apps/web/src/app/layout/shell.ts — оболочка закрытой части: навигация + контент
import { Location } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { AppearanceSync } from '@web/entities/profile';
import { TPipe } from '@web/shared/i18n';
import { telegramWebApp } from '@web/shared/lib/telegram';
import { AppNav } from '@web/widgets/app-nav';
import { SyncStatus } from '@web/widgets/sync-status';
import { filter, scan } from 'rxjs';

/** Экраны вкладок: на них «Назад» не нужна */
const TAB_ROOTS = new Set(['/today', '/nutrition', '/profile']);
const pathOf = (url: string) => url.split(/[?#]/)[0] ?? '/';

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, AppNav, SyncStatus, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex min-h-dvh flex-wrap lg:flex-nowrap">
      <app-nav />
      <!-- pb-28: место под нижнюю навигацию (72px + safe area) на телефоне -->
      <main class="min-w-0 flex-1 px-5 pt-6 pb-28 lg:px-8 lg:pt-8 lg:pb-8">
        @if (showBack()) {
          <!-- вложенные экраны профиля на телефоне; в Telegram — его системная «Назад», на десктопе — боковое меню -->
          <div class="mx-auto -mt-3 mb-1 max-w-2xl lg:hidden">
            <button type="button" class="-ml-2 flex h-11 items-center gap-1 rounded-full px-2 text-[15px] font-bold text-accent-text" (click)="back()">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>
              {{ 'common.back' | t }}
            </button>
          </div>
        }
        <div class="mx-auto max-w-2xl lg:max-w-5xl"><app-sync-status /></div>
        <router-outlet />
      </main>
    </div>
  `,
})
export class Shell {
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly inTelegram = telegramWebApp() !== null;

  constructor() {
    // оболочка — только для вошедших: подтянуть цвета, тему и язык из профиля (одинаково в вебе и Telegram)
    inject(AppearanceSync).pull().catch(() => undefined);
  }

  private readonly nav = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      // count — сколько экранов открыли внутри оболочки: открыли сразу вложенный — «назад» ведёт в профиль, а не из приложения
      scan((acc, e) => ({ path: pathOf(e.urlAfterRedirects), count: acc.count + 1 }), { path: '', count: 0 }),
    ),
    { initialValue: { path: pathOf(this.router.url), count: 1 } },
  );

  protected readonly showBack = computed(() => !this.inTelegram && !TAB_ROOTS.has(this.nav().path));

  protected back(): void {
    if (this.nav().count > 1) this.location.back();
    else void this.router.navigateByUrl('/profile');
  }
}
