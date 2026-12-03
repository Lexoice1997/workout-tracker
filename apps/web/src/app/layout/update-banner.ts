// apps/web/src/app/layout/update-banner.ts — обновление приложения после деплоя.
// Service worker отдаёт кэш и сам ищет новую версию только при загрузке страницы. Установленное приложение
// (иконка на экране) не перезагружается, а возвращается из фона — поэтому проверяем сами и подхватываем новую версию.
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { SwUpdate, type VersionReadyEvent } from '@angular/service-worker';
import { TPipe } from '@web/shared/i18n';
import { filter, fromEvent, interval, merge } from 'rxjs';

const CHECK_EVERY_MS = 30 * 60_000;

/** Во время тренировки не перезагружаем сами: в полях могут быть невведённые цифры */
const isBusy = (url: string) => url.startsWith('/workout');

@Component({
  selector: 'app-update-banner',
  imports: [TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './update-banner.html',
})
export class UpdateBanner {
  protected readonly ready = signal(false);

  constructor() {
    const sw = inject(SwUpdate);
    const router = inject(Router);
    const destroyRef = inject(DestroyRef);
    if (!sw.isEnabled) return; // dev-сервер: service worker выключен

    // проверка: при старте, при возврате приложения на экран и раз в полчаса
    const check = () => void sw.checkForUpdate().catch(() => undefined); // без сети — в другой раз
    check();
    merge(
      fromEvent(document, 'visibilitychange').pipe(filter(() => document.visibilityState === 'visible')),
      interval(CHECK_EVERY_MS),
    )
      .pipe(takeUntilDestroyed(destroyRef))
      .subscribe(check);

    // новая версия скачана: вне тренировки — сразу перезагрузка, на тренировке — кнопка
    sw.versionUpdates
      .pipe(
        filter((e): e is VersionReadyEvent => e.type === 'VERSION_READY'),
        takeUntilDestroyed(destroyRef),
      )
      .subscribe(() => (isBusy(router.url) ? this.ready.set(true) : this.reload()));

    // ушёл с тренировки, а обновление ждёт — перезагружаемся на новом экране
    router.events
      .pipe(
        filter((e): e is NavigationEnd => e instanceof NavigationEnd),
        filter((e) => this.ready() && !isBusy(e.urlAfterRedirects)),
        takeUntilDestroyed(destroyRef),
      )
      .subscribe(() => this.reload());

    // кэш service worker'а сломан (часть файлов старой версии удалена) — только перезагрузка
    sw.unrecoverable.pipe(takeUntilDestroyed(destroyRef)).subscribe(() => this.reload());
  }

  protected reload(): void {
    document.location.reload(); // SW отдаёт новую версию при перезагрузке
  }
}
