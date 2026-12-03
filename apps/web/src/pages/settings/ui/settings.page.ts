// apps/web/src/pages/settings/ui/settings.page.ts — «Настройки»: аккаунт, вид, тренировка, данные, выход и удаление
import { ChangeDetectionStrategy, Component, computed, inject, type OnInit, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AppearanceSync, ProfileSettings, REST_CHOICES } from '@web/entities/profile';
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

const LABEL = 'px-1 text-xs font-extrabold uppercase tracking-[0.06em] text-muted';
const CARD = 'flex flex-col divide-y divide-line overflow-hidden rounded-[20px] bg-surface';
const ROW = 'flex min-h-14 items-center gap-3 px-4 py-2';
// кружок цвета: левая-верхняя половина — светлая тема, правая-нижняя — тёмная
const SWATCH = 'size-11 shrink-0 rounded-full shadow-[inset_0_0_0_1px_rgb(0_0_0/0.1)]';
const SWATCH_ON = 'ring-2 ring-ink ring-offset-2 ring-offset-surface';
const split = (light: string, dark: string) => `linear-gradient(135deg, ${light} 50%, ${dark} 50%)`;

const INPUT = 'h-12 w-full rounded-xl border border-line bg-surface px-3.5 text-base outline-none focus:border-accent';

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

@Component({
  selector: 'app-settings-page',
  imports: [ExportButtons, TelegramNotify, UiButton, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let s = profile.settings();
    <div class="mx-auto flex max-w-xl flex-col gap-5">
      <h1 class="font-display text-2xl font-bold">{{ 'settings.title' | t }}</h1>

      <!-- Аккаунт -->
      <section class="flex flex-col gap-2" aria-labelledby="set-account">
        <h2 id="set-account" class="${LABEL}">{{ 'settings.account' | t }}</h2>
        <div class="${CARD}">
          <div class="${ROW}">
            <label for="set-name" class="shrink-0 text-[15px] font-semibold">{{ 'settings.name' | t }}</label>
            <input id="set-name" type="text" maxlength="60" autocomplete="given-name" enterkeyhint="done"
                   class="min-w-0 flex-1 bg-transparent text-right text-[15px] outline-none placeholder:text-muted"
                   [placeholder]="'settings.namePlaceholder' | t" [value]="s.displayName ?? ''"
                   (change)="saveName($any($event.target).value)" (keydown.enter)="$any($event.target).blur()" />
          </div>
          <div class="${ROW}">
            <span class="shrink-0 text-[15px] font-semibold">{{ 'settings.email' | t }}</span>
            <span class="min-w-0 flex-1 truncate text-right text-[15px] text-muted">{{ session.email() }}</span>
          </div>
          <div class="flex flex-col">
            <div class="${ROW}">
              <span class="flex-1 text-[15px] font-semibold">{{ 'settings.password' | t }}</span>
              @if (!passwordOpen()) {
                <button type="button" class="-mr-2 h-11 rounded-full px-3 text-[15px] font-bold text-accent-text" (click)="openPassword()">{{ 'settings.change' | t }}</button>
              }
            </div>
            @if (passwordOpen()) {
              <form class="flex flex-col gap-2.5 px-4 pb-4" (submit)="$event.preventDefault(); changePassword()">
                <label class="sr-only" for="set-pass">{{ 'settings.newPassword' | t }}</label>
                <input id="set-pass" type="password" autocomplete="new-password" minlength="8" class="${INPUT}"
                       [placeholder]="'settings.newPasswordPlaceholder' | t" [value]="password()" (input)="password.set($any($event.target).value)" />
                <label class="sr-only" for="set-pass2">{{ 'settings.repeatPassword' | t }}</label>
                <input id="set-pass2" type="password" autocomplete="new-password" class="${INPUT}"
                       [placeholder]="'settings.repeatPlaceholder' | t" [value]="password2()" (input)="password2.set($any($event.target).value)" />
                @if (passwordError(); as e) { <p role="alert" class="text-sm text-red-600">{{ e }}</p> }
                <div class="flex gap-2">
                  <button uiButton size="md" type="submit" class="flex-1" [disabled]="passwordBusy()">{{ (passwordBusy() ? 'common.saving' : 'common.save') | t }}</button>
                  <button uiButton="secondary" size="md" type="button" class="flex-1" (click)="passwordOpen.set(false)">{{ 'common.cancel' | t }}</button>
                </div>
              </form>
            }
          </div>
        </div>
        @if (accountNote(); as n) { <p role="status" class="px-1 text-[13px] text-muted">{{ n }}</p> }
      </section>

      <!-- Внешний вид -->
      <section class="flex flex-col gap-2" aria-labelledby="set-look">
        <h2 id="set-look" class="${LABEL}">{{ 'settings.look' | t }}</h2>
        <div class="${CARD}">
          <div class="flex flex-col gap-2.5 px-4 py-3.5">
            <span id="set-theme" class="text-[15px] font-semibold">{{ 'settings.theme' | t }}</span>
            <div role="radiogroup" aria-labelledby="set-theme" class="grid grid-cols-3 gap-1 rounded-[14px] bg-surface-2 p-1">
              @for (o of themes; track o.value) {
                <button type="button" role="radio" [attr.aria-checked]="theme() === o.value" (click)="pickTheme(o.value)"
                        class="min-h-11 rounded-[11px] px-2 text-sm font-bold"
                        [class]="theme() === o.value ? 'bg-surface text-ink shadow-sm' : 'text-muted'">{{ o.label | t }}</button>
              }
            </div>
            <p class="text-[13px] text-muted">{{ (theme() === 'system' ? systemHint : 'settings.themeHintManual') | t }}</p>
          </div>
          <div class="flex flex-col gap-2.5 px-4 py-3.5">
            <span id="set-lang" class="text-[15px] font-semibold">{{ 'settings.language' | t }}</span>
            <div role="radiogroup" aria-labelledby="set-lang" class="grid grid-cols-2 gap-1 rounded-[14px] bg-surface-2 p-1">
              @for (l of langs; track l) {
                <button type="button" role="radio" [attr.aria-checked]="l === currentLang" [attr.lang]="l" (click)="pickLang(l)"
                        class="min-h-11 rounded-[11px] px-2 text-sm font-bold"
                        [class]="l === currentLang ? 'bg-surface text-ink shadow-sm' : 'text-muted'">{{ langNames[l] }}</button>
              }
            </div>
            <p class="text-[13px] text-muted">{{ 'settings.languageHint' | t }}</p>
          </div>
          @let c = colors();
          <div class="flex flex-col gap-3 px-4 py-3.5">
            <div class="flex items-baseline justify-between gap-3">
              <span id="set-primary" class="text-[15px] font-semibold">{{ 'settings.primaryColor' | t }}</span>
              <span class="text-[15px] font-bold text-accent-text">{{ primaryLabel() | t }}</span>
            </div>
            <div role="radiogroup" aria-labelledby="set-primary" class="flex flex-wrap gap-3">
              @for (p of primaries; track p.id) {
                <button type="button" role="radio" [attr.aria-checked]="c.primary === p.id" [attr.aria-label]="p.label | t" [title]="p.label | t"
                        (click)="pickColors({ primary: p.id })" class="${SWATCH}" [class]="c.primary === p.id ? '${SWATCH_ON}' : ''"
                        [style.background]="p.bg"></button>
              }
            </div>
            <div class="mt-1 flex items-baseline justify-between gap-3">
              <span id="set-secondary" class="text-[15px] font-semibold">{{ 'settings.secondaryColor' | t }}</span>
              <span class="text-[15px] font-bold text-warm">{{ secondaryLabel() | t }}</span>
            </div>
            <div role="radiogroup" aria-labelledby="set-secondary" class="flex flex-wrap gap-3">
              @for (p of secondaries; track p.id) {
                <button type="button" role="radio" [attr.aria-checked]="c.secondary === p.id" [attr.aria-label]="p.label | t" [title]="p.label | t"
                        (click)="pickColors({ secondary: p.id })" class="${SWATCH}" [class]="c.secondary === p.id ? '${SWATCH_ON}' : ''"
                        [style.background]="p.bg"></button>
              }
            </div>
            <p class="text-[13px] text-muted">{{ 'settings.colorsHint' | t }}</p>
          </div>
        </div>
      </section>

      <!-- Тренировка -->
      <section class="flex flex-col gap-2" aria-labelledby="set-training">
        <h2 id="set-training" class="${LABEL}">{{ 'settings.training' | t }}</h2>
        <div class="${CARD}">
          <div class="flex flex-col gap-2.5 px-4 py-3.5">
            <div class="flex items-baseline justify-between gap-3">
              <span id="set-rest" class="text-[15px] font-semibold">{{ 'settings.restDefault' | t }}</span>
              <span class="text-[15px] font-bold text-accent-text">{{ s.restDefaultSec ? rest(s.restDefaultSec) : ('common.off' | t) }}</span>
            </div>
            <div role="radiogroup" aria-labelledby="set-rest" class="flex flex-wrap gap-2">
              @for (sec of restChoices; track sec) {
                <button type="button" role="radio" [attr.aria-checked]="s.restDefaultSec === sec" (click)="saveRest(sec)"
                        class="h-10 min-w-14 rounded-full px-3 text-sm font-extrabold"
                        [class]="s.restDefaultSec === sec ? 'bg-accent text-on-accent' : 'bg-surface-2 text-ink'">{{ sec === 0 ? ('common.off' | t) : rest(sec) }}</button>
              }
            </div>
            <p class="text-[13px] text-muted">{{ 'settings.restHint' | t }}</p>
          </div>
          <div class="${ROW}">
            <span id="set-vibrate" class="flex-1 text-[15px] font-semibold">{{ 'settings.vibrate' | t }}</span>
            <button type="button" role="switch" aria-labelledby="set-vibrate" [attr.aria-checked]="s.restVibrate" (click)="saveVibrate(!s.restVibrate)"
                    class="relative h-8 w-[52px] shrink-0 rounded-full transition-colors" [class]="s.restVibrate ? 'bg-accent' : 'bg-track'">
              <span class="absolute top-1 left-1 size-6 rounded-full bg-white shadow transition-transform" [class.translate-x-5]="s.restVibrate"></span>
            </button>
          </div>
        </div>
        @if (trainingError(); as e) { <p role="alert" class="px-1 text-[13px] text-red-600">{{ e }}</p> }
      </section>

      <!-- Напоминания в Telegram -->
      <section class="flex flex-col gap-2" aria-labelledby="set-notify">
        <h2 id="set-notify" class="${LABEL}">{{ 'notify.section' | t }}</h2>
        <app-telegram-notify />
      </section>

      <!-- Данные -->
      <section class="flex flex-col gap-2" aria-labelledby="set-data">
        <h2 id="set-data" class="${LABEL}">{{ 'settings.data' | t }}</h2>
        <div class="flex flex-col gap-3 rounded-[20px] bg-surface px-4 py-3.5">
          <div class="flex flex-col gap-0.5">
            <span class="text-[15px] font-semibold">{{ 'settings.export' | t }}</span>
            <p class="text-[13px] text-muted">{{ 'settings.exportHint' | t }}</p>
          </div>
          <app-export-buttons />
        </div>
      </section>

      <!-- Выход и удаление -->
      <section class="flex flex-col gap-3" [attr.aria-label]="'settings.exit' | t">
        @if (confirmLeave()) {
          <div role="alert" class="flex flex-col gap-2 rounded-[20px] bg-amber-50 p-4">
            <p class="text-sm text-amber-950">{{ 'settings.pendingWarning' | t: { n: pendingCount() } }}</p>
            <div class="flex gap-2">
              <button uiButton="danger" size="md" type="button" class="flex-1" (click)="signOut(true)">{{ 'settings.signOutAnyway' | t }}</button>
              <button uiButton="secondary" size="md" type="button" class="flex-1" (click)="confirmLeave.set(false)">{{ 'settings.stay' | t }}</button>
            </div>
          </div>
        } @else {
          <button uiButton="secondary" type="button" [disabled]="leaving()" (click)="signOut()">{{ (leaving() ? 'settings.signingOut' : 'settings.signOut') | t }}</button>
        }

        @if (deleteOpen()) {
          <form class="flex flex-col gap-3 rounded-[20px] border border-red-300 bg-surface p-4" aria-labelledby="set-delete"
                (submit)="$event.preventDefault(); deleteAccount()">
            <h2 id="set-delete" class="text-[15px] font-bold text-red-600">{{ 'settings.deleteTitle' | t }}</h2>
            <p class="text-sm text-muted">{{ 'settings.deleteText' | t }}</p>
            <label for="set-delete-word" class="text-sm font-semibold">{{ 'settings.deletePrompt' | t: { word: deleteWord() } }}</label>
            <input id="set-delete-word" type="text" autocomplete="off" autocapitalize="characters" class="${INPUT}"
                   [value]="deleteText()" (input)="deleteText.set($any($event.target).value)" />
            @if (deleteError(); as e) { <p role="alert" class="text-sm text-red-600">{{ e }}</p> }
            <div class="flex gap-2">
              <button uiButton="danger" size="md" type="submit" class="flex-1" [disabled]="!deleteReady() || deleting()">
                {{ (deleting() ? 'settings.deleting' : 'settings.deleteForever') | t }}
              </button>
              <button uiButton="secondary" size="md" type="button" class="flex-1" [disabled]="deleting()" (click)="closeDelete()">{{ 'common.cancel' | t }}</button>
            </div>
          </form>
        } @else {
          <button type="button" class="h-11 self-center rounded-full px-4 text-[15px] font-bold text-red-600" (click)="deleteOpen.set(true)">{{ 'settings.deleteAccount' | t }}</button>
        }
      </section>
    </div>
  `,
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
  protected readonly restChoices = REST_CHOICES;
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

  protected async saveRest(restDefaultSec: number): Promise<void> {
    await this.saveTraining({ restDefaultSec });
  }

  protected async saveVibrate(restVibrate: boolean): Promise<void> {
    await this.saveTraining({ restVibrate });
  }

  private async saveTraining(patch: { restDefaultSec?: number; restVibrate?: boolean }): Promise<void> {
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
