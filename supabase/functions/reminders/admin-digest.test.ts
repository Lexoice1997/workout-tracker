// supabase/functions/reminders/admin-digest.test.ts — сводка владельцу: кому слать и что считать
import { assert, assertEquals, assertFalse, assertStringIncludes } from 'jsr:@std/assert@1.0.19';
import { adminDigest, isOwner, type DigestActivity, type DigestInput } from './admin-digest.ts';

const OWNER = 'owner';
const base = (patch: Partial<DigestInput> = {}): DigestInput => ({
  ownerId: OWNER,
  users: [{ id: OWNER, createdAt: '2026-11-01T05:00:00Z' }],
  activity: [],
  telegramUserIds: new Set([OWNER]),
  from: '2026-11-30',
  to: '2026-12-06',
  ...patch,
});
const act = (userId: string, kind: DigestActivity['kind'], date: string): DigestActivity => ({ userId, kind, date });

Deno.test('isOwner: совпадает id — владелец', () => assert(isOwner(OWNER, OWNER)));
Deno.test('isOwner: чужой id — нет', () => assertFalse(isOwner('x', OWNER)));
Deno.test('isOwner: OWNER_USER_ID не задан — никто не владелец', () => {
  assertFalse(isOwner('', ''));
  assertFalse(isOwner('x', undefined));
});

Deno.test('сводка: владелец не считается среди «других»', () => {
  const text = adminDigest(base({ activity: [act(OWNER, 'meal', '2026-12-01')] }));
  assertStringIncludes(text, 'Всего 1 · новых за неделю 0 · в Telegram 0');
  assertStringIncludes(text, 'Активны кроме тебя: 0 из 0');
});

Deno.test('сводка: новые за неделю — с датой и тем, что записали', () => {
  const text = adminDigest(base({
    users: [{ id: OWNER, createdAt: '2026-11-01T05:00:00Z' }, { id: 'a', createdAt: '2026-12-03T10:00:00Z' }],
    activity: [act('a', 'body', '2026-12-03'), act('a', 'meal', '2026-12-04'), act('a', 'meal', '2026-12-05')],
  }));
  assertStringIncludes(text, 'новых за неделю 1');
  assertStringIncludes(text, '• 03.12 — 🍽×2 ⚖️×1');
  assertStringIncludes(text, '🍽 еда: 1 чел. (2)');
});

Deno.test('сводка: новичок без записей — «ничего не записал»', () => {
  const text = adminDigest(base({ users: [{ id: OWNER, createdAt: '2026-11-01T00:00:00Z' }, { id: 'b', createdAt: '2026-12-01T00:00:00Z' }] }));
  assertStringIncludes(text, '• 01.12 — ничего не записал');
});

Deno.test('сводка: активность вне недели не считается', () => {
  const text = adminDigest(base({
    users: [{ id: OWNER, createdAt: '2026-11-01T00:00:00Z' }, { id: 'c', createdAt: '2026-11-10T00:00:00Z' }],
    activity: [act('c', 'workout', '2026-11-29'), act('c', 'workout', '2026-12-07')],
  }));
  assertStringIncludes(text, 'Активны кроме тебя: 0 из 1');
});

Deno.test('сводка: удержание — новички прошлой недели, вернувшиеся на этой', () => {
  const text = adminDigest(base({
    users: [
      { id: OWNER, createdAt: '2026-11-01T00:00:00Z' },
      { id: 'd', createdAt: '2026-11-24T00:00:00Z' },
      { id: 'e', createdAt: '2026-11-26T00:00:00Z' },
    ],
    activity: [act('d', 'workout', '2026-12-02')],
  }));
  assertStringIncludes(text, 'Новички прошлой недели вернулись: 1 из 2');
});

Deno.test('сводка: ни почт, ни id в тексте', () => {
  const text = adminDigest(base({ users: [{ id: OWNER, createdAt: '2026-11-01T00:00:00Z' }, { id: 'secret-uuid', createdAt: '2026-12-02T00:00:00Z' }] }));
  assertFalse(text.includes('secret-uuid'));
  assertEquals(text.includes('@'), false);
});
