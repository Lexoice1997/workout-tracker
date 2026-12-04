// apps/web/src/pages/settings/ui/settings.page.ts — «Настройки»: аккаунт, вид, тренировка, питание, данные, выход и удаление
import { ChangeDetectionStrategy, Component, computed, inject, type OnInit, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AppearanceSync, ProfileSettings } from '@web/entities/profile';
import { SessionStore } from '@web/entities/session';
import { WorkoutOutbox } from '@web/entities/workout';
import { Outbox } from '@web/shared/lib/outbox';
import { ExportButtons } from '@web/features/export-data';
import { TelegramNotify } from './telegram-notify';
import { lang, LANG_NAMES, LANGS, LOCALE, setLanguage, t, TPipe, type Lang, type TKey } from '@web/shared/i18n';
import { clearDataCaches } from '@web/shared/lib/clear-data-caches';
import { formatRest } from '@web/shared/lib/format';
import { colorPrefs, PRIMARY, SECONDARY, setColors } from '@web/shared/lib/palette';
import { telegramWebApp } from '@web/shared/lib/telegram';
import { setThemePref, themePref, type ThemePref } from '@web/shared/lib/theme';
import { UiButton } from '@web/shared/ui';

const split = (light: string, dark: string) => `linear-gradient(135deg, ${light} 50%, ${dark} 50%)`;

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

@Component({
  selector: 'app-settings-page',
  imports: [ExportButtons, TelegramNotify, UiButton, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './settings.page.html',
})
export class SettingsPage implements OnInit {
  protected readonly session = inject(SessionStore);
  protected readonly profile = inject(ProfileSettings);
  private readonly appearance = inject(AppearanceSync);
  private readonly outbox = inject(WorkoutOutbox);
  private readonly otherOutbox = inject(Outbox); // еда и вода
  protected readonly pendingCount = computed(() => this.outbox.pending() + this.otherOutbox.pending());
  private readonly router = inject(Router);

  protected readonly rest = formatRest;
  /** Слово для подтверждения удаления на языке интерфейса: случайно не напечатаешь */
  protected readonly deleteWord = () => t('settings.deleteWord');
  protected readonly langs = LANGS;
  protected readonly langNames = LANG_NAMES;
  protected readonly currentLang = lang;

  // аккаунт
  protected readonly accountNote = signal<string | null>(null);
  protected readonly passwordOpen = signal(false);
  protected readonly password = signal('');
  protected readonly password2 = signal('');
  protected readonly passwordBusy = signal(false);
  protected readonly passwordError = signal<string | null>(null);

  // тренировка
  protected readonly trainingError = signal<string | null>(null);
  // питание
  protected readonly nutritionError = signal<string | null>(null);

  // выход и удаление
  protected readonly leaving = signal(false);
  protected readonly confirmLeave = signal(false);
  protected readonly deleteOpen = signal(false);
  protected readonly deleteText = signal('');
  protected readonly deleting = signal(false);
  protected readonly deleteError = signal<string | null>(null);
  protected readonly deleteReady = computed(
    () => this.deleteText().trim().toLocaleUpperCase(LOCALE) === this.deleteWord().toLocaleUpperCase(LOCALE),
  );

  // тема
  private readonly inTelegram = telegramWebApp() !== null;
  protected readonly theme = themePref.asReadonly();
  protected readonly themes: readonly { readonly value: ThemePref; readonly label: TKey }[] = [
    { value: 'system', label: this.inTelegram ? 'settings.themeTelegram' : 'settings.themeSystem' },
    { value: 'light', label: 'settings.themeLight' },
    { value: 'dark', label: 'settings.themeDark' },
  ];
  // цвета
  protected readonly colors = colorPrefs.asReadonly();
  protected readonly primaries = PRIMARY.map((p) => ({ id: p.id, label: p.label, bg: split(p.light.accent, p.dark.accent) }));
  protected readonly secondaries = SECONDARY.map((p) => ({ id: p.id, label: p.label, bg: split(p.light.warm, p.dark.warm) }));
  protected readonly primaryLabel = computed(() => PRIMARY.find((p) => p.id === this.colors().primary)?.label ?? PRIMARY[0].label);
  protected readonly primaryBg = computed(() => (this.primaries.find((p) => p.id === this.colors().primary) ?? this.primaries[0])?.bg ?? '');
  protected readonly secondaryBg = computed(() => (this.secondaries.find((p) => p.id === this.colors().secondary) ?? this.secondaries[0])?.bg ?? '');
  protected readonly secondaryLabel = computed(() => SECONDARY.find((p) => p.id === this.colors().secondary)?.label ?? SECONDARY[0].label);

  protected readonly systemHint: TKey = this.inTelegram ? 'settings.themeHintTelegram' : 'settings.themeHintSystem';

  ngOnInit(): void {
    void this.profile.load();
  }

  protected async saveName(raw: string): Promise<void> {
    const displayName = raw.trim().slice(0, 60) || null;
    if (displayName === this.profile.settings().displayName) return;
    try {
      await this.profile.save({ displayName });
      this.accountNote.set(t(displayName ? 'settings.nameSaved' : 'settings.nameRemoved'));
    } catch (e) {
      this.accountNote.set(t('common.notSaved', { error: message(e) }));
    }
  }

  protected openPassword(): void {
    this.password.set('');
    this.password2.set('');
    this.passwordError.set(null);
    this.passwordOpen.set(true);
  }

  protected async changePassword(): Promise<void> {
    const p = this.password();
    if (p.length < 8) return this.passwordError.set(t('settings.passwordMin')); // как при регистрации
    if (p !== this.password2()) return this.passwordError.set(t('settings.passwordMismatch'));
    this.passwordBusy.set(true);
    const error = await this.session.updatePassword(p);
    this.passwordBusy.set(false);
    if (error) return this.passwordError.set(error);
    this.passwordOpen.set(false);
    this.accountNote.set(t('settings.passwordChanged'));
  }

  protected pickTheme(pref: ThemePref): void {
    setThemePref(pref);
    void this.appearance.save({ theme: pref }).catch(() => undefined); // без сети — останется на этом устройстве
  }

  protected pickColors(patch: { primary?: string; secondary?: string }): void {
    setColors(patch);
    void this.appearance.save(patch).catch(() => undefined);
  }

  protected async pickLang(next: Lang): Promise<void> {
    // сначала в профиль — иначе после перезагрузки синхронизация вернула бы старый язык
    await this.appearance.save({ lang: next }).catch(() => undefined);
    setLanguage(next); // перезагрузка: все строки и даты сразу на новом языке
  }

  protected async saveVibrate(restVibrate: boolean): Promise<void> {
    await this.saveTraining({ restVibrate });
  }

  protected async saveTrackWater(trackWater: boolean): Promise<void> {
    this.nutritionError.set(null);
    try {
      await this.profile.save({ trackWater });
    } catch (e) {
      this.nutritionError.set(t('common.notSaved', { error: message(e) }));
    }
  }

  private async saveTraining(patch: { restVibrate?: boolean }): Promise<void> {
    this.trainingError.set(null);
    try {
      await this.profile.save(patch);
    } catch (e) {
      this.trainingError.set(t('common.notSaved', { error: message(e) }));
    }
  }

  protected async signOut(force = false): Promise<void> {
    if (!force && this.pendingCount() > 0) return this.confirmLeave.set(true); // не терять подходы молча
    this.leaving.set(true);
    await clearDataCaches(); // ответы API в кэше SW — данные этого пользователя
    await Promise.all([this.outbox.clear(), this.otherOutbox.clear()]); // предупредили выше: неотправленное пропадает
    await this.session.signOut();
    this.profile.reset();
    await this.router.navigateByUrl('/login');
  }

  protected closeDelete(): void {
    this.deleteOpen.set(false);
    this.deleteText.set('');
    this.deleteError.set(null);
  }

  protected async deleteAccount(): Promise<void> {
    if (!this.deleteReady() || this.deleting()) return;
    this.deleting.set(true);
    this.deleteError.set(null);
    const error = await this.session.deleteAccount();
    if (error) {
      this.deleting.set(false);
      return this.deleteError.set(error);
    }
    await Promise.all([clearDataCaches(), this.outbox.clear(), this.otherOutbox.clear()]);
    this.profile.reset();
    await this.router.navigateByUrl('/login', { replaceUrl: true });
  }
}
