// apps/web/src/app/layout/shell.ts — оболочка закрытой части: навигация + контент
import { Location } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { AppearanceSync } from '@web/entities/profile';
import { TPipe } from '@web/shared/i18n';
import { canGoBack } from '@web/shared/lib/nav-history';
import { telegramWebApp } from '@web/shared/lib/telegram';
import { AppNav } from '@web/widgets/app-nav';
import { SyncStatus } from '@web/widgets/sync-status';
import { filter, map } from 'rxjs';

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
      map((e) => pathOf(e.urlAfterRedirects)),
    ),
    { initialValue: pathOf(this.router.url) },
  );

  protected readonly showBack = computed(() => !this.inTelegram && !TAB_ROOTS.has(this.nav()));

  protected back(): void {
    // открыли сразу вложенный экран — «назад» ведёт в профиль, а не из приложения.
    // Не счётчик в Shell: из /workout (вне оболочки) Shell создаётся заново, и «назад» уводил в профиль
    if (canGoBack(this.location)) this.location.back();
    else void this.router.navigateByUrl('/profile');
  }
}
