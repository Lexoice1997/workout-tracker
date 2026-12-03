// apps/web/src/shared/lib/nav-history.ts — есть ли куда возвращаться внутри приложения.
// Счётчик в компоненте не годится: /workout живёт вне оболочки, и Shell пересоздаётся при каждом входе.
// Angular сам пишет navigationId в history.state; 1 — первая страница сессии (открыли по ссылке или перезагрузили).
import type { Location } from '@angular/common';

export function canGoBack(location: Location): boolean {
  const state = location.getState() as { navigationId?: unknown } | null;
  return typeof state?.navigationId === 'number' && state.navigationId > 1;
}
