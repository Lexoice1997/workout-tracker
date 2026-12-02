// apps/web/src/entities/profile/model/appearance-sync.ts — цвета, тема и язык одинаковые на всех устройствах.
// На устройстве они лежат в localStorage (их читает скрипт в index.html до старта — без мигания),
// а источник правды — profiles.ui_prefs: у Telegram Mini App своё хранилище, и без сервера веб и Telegram расходились.
import { inject, Injectable } from '@angular/core';
import type { Json } from '@tracker/db-types';
import { SUPABASE } from '@web/shared/api';
import { lang, LANGS, setLanguage, type Lang } from '@web/shared/i18n';
import { colorPrefs, PRIMARY, SECONDARY, setColors } from '@web/shared/lib/palette';
import { setThemePref, themePref, type ThemePref } from '@web/shared/lib/theme';

export interface UiPrefs {
  readonly primary: string;
  readonly secondary: string;
  readonly theme: ThemePref;
  readonly lang: Lang;
}

const THEMES: readonly ThemePref[] = ['system', 'light', 'dark'];

/** jsonb из базы → только известные значения; мусор и чужие ключи отбрасываем */
function parse(raw: Json | null | undefined): Partial<UiPrefs> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const out: { -readonly [K in keyof UiPrefs]?: UiPrefs[K] } = {};
  if (PRIMARY.some((p) => p.id === r['primary'])) out.primary = r['primary'] as string;
  if (SECONDARY.some((p) => p.id === r['secondary'])) out.secondary = r['secondary'] as string;
  if (THEMES.includes(r['theme'] as ThemePref)) out.theme = r['theme'] as ThemePref;
  if (LANGS.includes(r['lang'] as Lang)) out.lang = r['lang'] as Lang;
  return out;
}

const current = (): UiPrefs => ({ ...colorPrefs(), theme: themePref(), lang });

/** Всё по умолчанию — значит, человек тут ничего не выбирал */
const isDefault = (p: UiPrefs): boolean =>
  p.primary === PRIMARY[0].id && p.secondary === SECONDARY[0].id && p.theme === 'system' && p.lang === 'ru';

@Injectable({ providedIn: 'root' })
export class AppearanceSync {
  private readonly sb = inject(SUPABASE);

  /**
   * После входа: в профиле уже есть выбор — применяем его здесь (язык — с перезагрузкой, один раз);
   * в профиле пусто — отправляем выбор этого устройства, но только если он не по умолчанию: иначе
   * Telegram с заводскими цветами, открытый первым, затёр бы цвета, выбранные в вебе.
   */
  async pull(): Promise<void> {
    const { data, error } = await this.sb.from('profiles').select('ui_prefs').maybeSingle();
    if (error) return; // без сети — остаётся локальный выбор
    const remote = parse(data?.ui_prefs);
    if (!remote || Object.keys(remote).length === 0) {
      const local = current();
      if (!isDefault(local)) await this.push(local);
      return;
    }
    const local = current();
    if ((remote.primary && remote.primary !== local.primary) || (remote.secondary && remote.secondary !== local.secondary)) {
      setColors({ primary: remote.primary ?? local.primary, secondary: remote.secondary ?? local.secondary });
    }
    if (remote.theme && remote.theme !== local.theme) setThemePref(remote.theme);
    if (remote.lang && remote.lang !== local.lang) setLanguage(remote.lang); // перезагрузит страницу
  }

  /** Человек поменял вид в настройках: на устройстве уже применено — сохраняем в профиль */
  async save(patch: Partial<UiPrefs>): Promise<void> {
    await this.push({ ...current(), ...patch });
  }

  private async push(prefs: UiPrefs): Promise<void> {
    // строки профиля может не быть — upsert; user_id подставит default auth.uid()
    const { error } = await this.sb.from('profiles').upsert({ ui_prefs: { ...prefs } }, { onConflict: 'user_id' });
    if (error) throw new Error(error.message);
  }
}
