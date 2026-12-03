// apps/web/src/app/scroll-restoration.ts — прокрутка как в нативном приложении: «назад» возвращает туда, где был, новый экран — сверху.
// Браузерное восстановление не годится: данные экрана грузятся после перехода, страница в этот момент короткая —
// браузер упирается в низ пустой страницы и остаётся наверху. Ждём, пока контент дорастёт, и только тогда крутим.
import { inject } from '@angular/core';
import { NavigationEnd, NavigationStart, Router } from '@angular/router';

/** Дольше не ждём: экран так и не дорос (ошибка, пустой список) — крутим, насколько получится */
const WAIT_MS = 3000;
const pathOf = (url: string) => url.split(/[?#]/)[0] ?? '/';

/** provideAppInitializer */
export function setupScrollRestoration(): void {
  const router = inject(Router);
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

  // Ключ — id записи истории: у popstate это navigationId исходного перехода (Angular держит его в history.state)
  const positions = new Map<number, number>();
  let entryId = 0;
  let path = pathOf(router.url);
  let target: number | null = null;
  let cancel = (): void => undefined;

  router.events.subscribe((e) => {
    if (e instanceof NavigationStart) {
      positions.set(entryId, window.scrollY);
      cancel();
      target = e.restoredState ? (positions.get(e.restoredState.navigationId) ?? 0) : null;
      entryId = e.restoredState?.navigationId ?? e.id;
    } else if (e instanceof NavigationEnd) {
      const next = pathOf(e.urlAfterRedirects);
      const samePage = next === path; // поменялись только query-параметры — экран тот же, прокрутку не трогаем
      path = next;
      if (target !== null) cancel = restore(target);
      else if (!samePage) window.scrollTo(0, 0);
    }
  });
}

/** Крутит к y, как только страница достаточно высокая; палец или колесо пользователя — сразу сдаёмся */
function restore(y: number): () => void {
  const started = performance.now();
  let frame = 0;
  const stop = (): void => {
    cancelAnimationFrame(frame);
    removeEventListener('touchstart', stop);
    removeEventListener('wheel', stop);
  };
  addEventListener('touchstart', stop, { passive: true, once: true });
  addEventListener('wheel', stop, { passive: true, once: true });
  const tick = (): void => {
    const max = document.documentElement.scrollHeight - innerHeight;
    if (max >= y || performance.now() - started > WAIT_MS) {
      window.scrollTo(0, Math.min(y, Math.max(0, max)));
      stop();
      return;
    }
    frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
  return stop;
}
