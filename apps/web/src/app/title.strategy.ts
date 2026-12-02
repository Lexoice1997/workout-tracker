// apps/web/src/app/title.strategy.ts — заголовок вкладки на языке интерфейса: в роутах ключи, здесь перевод
import { inject, Injectable } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { type RouterStateSnapshot, TitleStrategy } from '@angular/router';
import { t, type TKey } from '@web/shared/i18n';

@Injectable({ providedIn: 'root' })
export class I18nTitleStrategy extends TitleStrategy {
  private readonly title = inject(Title);

  override updateTitle(snapshot: RouterStateSnapshot): void {
    const key = this.buildTitle(snapshot) as TKey | undefined;
    this.title.setTitle(key ? t(key) : t('app.name'));
  }
}
