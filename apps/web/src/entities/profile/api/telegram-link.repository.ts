// apps/web/src/entities/profile/api/telegram-link.repository.ts — привязка чата бота для напоминаний
// Привязать может только бот (по одноразовому коду); приложение читает статус, выдаёт код и отвязывает.
import { inject, Injectable } from '@angular/core';
import { SUPABASE } from '@web/shared/api';
import { lang } from '@web/shared/i18n';

@Injectable({ providedIn: 'root' })
export class TelegramLinkRepository {
  private readonly sb = inject(SUPABASE);

  /** Привязан ли Telegram к аккаунту */
  async linked(): Promise<boolean> {
    const { data, error } = await this.sb.from('telegram_links').select('user_id').maybeSingle();
    if (error) throw new Error(error.message);
    return data !== null;
  }

  /** Одноразовый код для t.me/<бот>?start=<код>, живёт 15 минут */
  async createCode(): Promise<string> {
    const { data, error } = await this.sb.rpc('create_telegram_link_code', { p_lang: lang });
    if (error) throw new Error(error.message);
    return data;
  }

  async unlink(): Promise<void> {
    const { error } = await this.sb.from('telegram_links').delete().not('user_id', 'is', null); // RLS: только своя строка
    if (error) throw new Error(error.message);
  }
}
