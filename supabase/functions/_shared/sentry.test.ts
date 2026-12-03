// supabase/functions/_shared/sentry.test.ts — обёртка serve(): отчёт об ошибке не должен ронять функцию
// и не должен уносить в Sentry тело запроса и ответа. Сеть подменена — в Sentry ничего не уходит.
import { assert, assertEquals, assertFalse } from 'jsr:@std/assert@1.0.19';
import { parseDsn, resetSentryForTests, withReporting } from './sentry.ts';

const DSN = 'https://publickey@o1.ingest.sentry.io/123';

interface Sent {
  readonly url: string;
  readonly body: string;
}

/** Подменить fetch и DSN на время теста */
async function withSentry(dsn: string | null, fetchImpl: (url: string, body: string) => Promise<Response>, run: (sent: Sent[]) => Promise<void>) {
  const sent: Sent[] = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const body = String(init?.body ?? '');
    sent.push({ url, body });
    return fetchImpl(url, body);
  }) as typeof fetch;
  if (dsn) Deno.env.set('SENTRY_DSN', dsn);
  else Deno.env.delete('SENTRY_DSN');
  resetSentryForTests();
  try {
    await run(sent);
  } finally {
    globalThis.fetch = realFetch;
    Deno.env.delete('SENTRY_DSN');
    resetSentryForTests();
  }
}

const ok = () => Promise.resolve(new Response('{}'));
const req = () => new Request('https://x.supabase.co/functions/v1/fn#tgWebAppData=secret', {
  method: 'POST',
  headers: { Authorization: 'Bearer user-jwt' },
  body: '{"initData":"user=private"}',
});

Deno.test('parseDsn: адрес envelope и ключ из DSN', () => {
  assertEquals(parseDsn(DSN)?.url, 'https://o1.ingest.sentry.io/api/123/envelope/?sentry_key=publickey&sentry_version=7');
});

Deno.test('parseDsn: пустой, мусор, без ключа или проекта — выключено', () => {
  for (const bad of [undefined, '', 'not a url', 'https://o1.ingest.sentry.io/123', 'https://key@o1.ingest.sentry.io/']) {
    assertEquals(parseDsn(bad), null, String(bad));
  }
});

Deno.test('без DSN: ответ как есть, в сеть не ходим', () =>
  withSentry(null, ok, async (sent) => {
    const res = await withReporting('fn', () => new Response('boom', { status: 500 }))(req());
    assertEquals(res.status, 500);
    assertEquals(sent.length, 0);
  }));

Deno.test('исключение → 500 { code: server } и отчёт', () =>
  withSentry(DSN, ok, async (sent) => {
    const res = await withReporting('fn', () => {
      throw new Error('kaboom');
    })(req());
    assertEquals(res.status, 500);
    assertEquals(await res.json(), { error: 'internal error', code: 'server' });
    assertEquals(sent.length, 1);
    assert(sent[0]?.body.includes('kaboom'));
  }));

Deno.test('ответ 5xx от функции → отчёт с кодом ошибки', () =>
  withSentry(DSN, ok, async (sent) => {
    await withReporting('fn', () => Response.json({ error: 'x', code: 'ai_failed' }, { status: 502 }))(req());
    assertEquals(sent.length, 1);
    assert(sent[0]?.body.includes('fn: HTTP 502 (ai_failed)'));
  }));

Deno.test('4xx и 2xx — без отчёта', () =>
  withSentry(DSN, ok, async (sent) => {
    await withReporting('fn', () => new Response('no', { status: 401 }))(req());
    await withReporting('fn', () => new Response('ok'))(req());
    assertEquals(sent.length, 0);
  }));

Deno.test('Sentry упал (fetch бросил) — функция всё равно отвечает', () =>
  withSentry(DSN, () => Promise.reject(new TypeError('network')), async () => {
    const res = await withReporting('fn', () => {
      throw new Error('kaboom');
    })(req());
    assertEquals(res.status, 500);
  }));

Deno.test('Sentry ответил 500 — функция отдаёт свой ответ', () =>
  withSentry(DSN, () => Promise.resolve(new Response('down', { status: 500 })), async () => {
    const res = await withReporting('fn', () => Response.json({ code: 'x' }, { status: 503 }))(req());
    assertEquals(res.status, 503);
  }));

Deno.test('в отчёт не уходят тело запроса, токен и hash с initData', () =>
  withSentry(DSN, ok, async (sent) => {
    await withReporting('fn', () => {
      throw new Error('kaboom');
    })(req());
    const body = sent[0]?.body ?? '';
    for (const leak of ['user-jwt', 'initData', 'private', 'tgWebAppData']) assertFalse(body.includes(leak), leak);
  }));

Deno.test('отчёт — envelope: заголовок, тип, событие с тегом функции', () =>
  withSentry(DSN, ok, async (sent) => {
    await withReporting('estimate-meal', () => {
      throw new Error('kaboom');
    })(req());
    const [head, type, event] = (sent[0]?.body ?? '').split('\n').map((l) => JSON.parse(l));
    assertEquals(head.dsn, DSN);
    assertEquals(type, { type: 'event' });
    assertEquals(event.tags, { function: 'estimate-meal', method: 'POST' });
    assertEquals(event.exception.values[0].value, 'kaboom');
  }));
