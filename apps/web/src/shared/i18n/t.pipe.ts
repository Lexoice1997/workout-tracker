// apps/web/src/shared/i18n/t.pipe.ts — {{ 'nav.profile' | t }}, {{ 'profile.workouts' | t: { n: total } }}
import { Pipe, type PipeTransform } from '@angular/core';
import { t, type Params, type TKey } from './i18n';

/** Чистый пайп: язык не меняется без перезагрузки, пересчитывать нечего */
@Pipe({ name: 't' })
export class TPipe implements PipeTransform {
  transform(key: TKey, params?: Params): string {
    return t(key, params);
  }
}
