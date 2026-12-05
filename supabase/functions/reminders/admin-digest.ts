// supabase/functions/reminders/admin-digest.ts — сводка для владельца по воскресеньям: кто пришёл, кто пользуется.
// Отдельный модуль с тестами: решает, кому слать (только владельцу), и считает цифры. Почты и имена в сообщение не идут —
// только даты и счётчики: Telegram — чужой сервер, а пользователи не соглашались светить там свой адрес.

export type ActivityKind = 'workout' | 'meal' | 'body' | 'water';

export interface DigestUser {
  readonly id: string;
  readonly createdAt: string; // ISO timestamp из auth.users
}

export interface DigestActivity {
  readonly userId: string;
  readonly kind: ActivityKind;
  readonly date: string; // 'YYYY-MM-DD'
}

export interface DigestInput {
  readonly ownerId: string;
  readonly users: readonly DigestUser[];
  readonly activity: readonly DigestActivity[];
  readonly telegramUserIds: ReadonlySet<string>;
  readonly from: string; // понедельник, включительно
  readonly to: string;   // воскресенье, включительно
}

/** Только владелец: пустой OWNER_USER_ID не делает владельцем никого (иначе сводку получил бы любой без id) */
export const isOwner = (userId: string, ownerId: string | undefined | null): boolean =>
  !!ownerId && ownerId.length > 0 && userId === ownerId;

const KINDS: readonly ActivityKind[] = ['workout', 'meal', 'body', 'water'];
const ICON: Readonly<Record<ActivityKind, string>> = { workout: '🏋️', meal: '🍽', body: '⚖️', water: '💧' };
const NAME: Readonly<Record<ActivityKind, string>> = { workout: 'тренировки', meal: 'еда', body: 'замеры', water: 'вода' };

const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const ddmm = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}`;

/** Что человек делал за период: { workout: 2, meal: 5, … } без нулей */
function countsOf(activity: readonly DigestActivity[], userId: string, from: string, to: string): Map<ActivityKind, number> {
  const m = new Map<ActivityKind, number>();
  for (const a of activity) {
    if (a.userId === userId && a.date >= from && a.date <= to) m.set(a.kind, (m.get(a.kind) ?? 0) + 1);
  }
  return m;
}

const describe = (c: Map<ActivityKind, number>): string =>
  c.size ? KINDS.filter((k) => c.has(k)).map((k) => `${ICON[k]}×${c.get(k)}`).join(' ') : 'ничего не записал';

/**
 * Текст сводки. Владелец в счётчики «других» не входит — интересно, пользуется ли кто-то кроме тебя.
 * Регистрация считается по дате UTC: на границе суток человек может попасть в соседнюю неделю — для сводки не страшно.
 */
export function adminDigest(input: DigestInput): string {
  const { ownerId, users, activity, telegramUserIds, from, to } = input;
  const others = users.filter((u) => u.id !== ownerId);
  const fresh = others.filter((u) => u.createdAt.slice(0, 10) >= from && u.createdAt.slice(0, 10) <= to)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  const active = others.filter((u) => countsOf(activity, u.id, from, to).size > 0);
  const byKind = KINDS.map((k) => {
    const rows = activity.filter((a) => a.kind === k && a.userId !== ownerId && a.date >= from && a.date <= to);
    return { k, people: new Set(rows.map((r) => r.userId)).size, rows: rows.length };
  }).filter((x) => x.rows > 0);

  // удержание: пришли на прошлой неделе — вернулись ли на этой
  const prevFrom = addDays(from, -7), prevTo = addDays(from, -1);
  const lastWeek = others.filter((u) => u.createdAt.slice(0, 10) >= prevFrom && u.createdAt.slice(0, 10) <= prevTo);
  const returned = lastWeek.filter((u) => countsOf(activity, u.id, from, to).size > 0);

  const lines = [
    `👥 Пользователи · ${ddmm(from)}–${ddmm(to)}`,
    `Всего ${users.length} · новых за неделю ${fresh.length} · в Telegram ${[...telegramUserIds].filter((id) => id !== ownerId).length}`,
    `Активны кроме тебя: ${active.length} из ${others.length}`,
  ];
  if (byKind.length) lines.push(byKind.map((x) => `${ICON[x.k]} ${NAME[x.k]}: ${x.people} чел. (${x.rows})`).join(' · '));
  if (fresh.length) {
    lines.push('', 'Новые:');
    for (const u of fresh) lines.push(`• ${ddmm(u.createdAt.slice(0, 10))} — ${describe(countsOf(activity, u.id, from, to))}`);
  }
  if (lastWeek.length) lines.push('', `Новички прошлой недели вернулись: ${returned.length} из ${lastWeek.length}`);
  return lines.join('\n');
}
