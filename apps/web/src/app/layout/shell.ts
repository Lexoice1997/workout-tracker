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
  templateUrl: './shell.html',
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
