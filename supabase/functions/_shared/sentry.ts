// supabase/functions/_shared/sentry.ts — ошибки Edge Functions в Sentry. `serve(name, handler)` вместо `Deno.serve`.
// Секрет функций SENTRY_DSN не задан → Sentry выключен, поведение то же, что у Deno.serve.
// Ловит: необработанное исключение (→ 500 { error, code: 'server' }) и любой ответ 5xx, который функция вернула сама.
// Персональных данных не шлём: ни запроса (там initData, токены), ни тела — только имя функции, метод и код ошибки.
//
// Без SDK, одним fetch в envelope API: `@sentry/deno` при init зовёт Deno.unrefTimer, а рантайм Supabase
// падает на нём (`TypeError: expected f64`) — с заданным DSN лежали все функции.
// Сбой отправки никогда не роняет функцию: отчёт — best effort.

/** https://<key>@<host>/<projectId> → адрес envelope и ключ */
export function parseDsn(dsn: string | undefined): { url: string; dsn: string } | null {
  if (!dsn) return null;
  try {
    const u = new URL(dsn);
    const project = u.pathname.replace(/^\/+/, '');
    if (!u.username || !project) return null;
    return { url: `${u.protocol}//${u.host}/api/${project}/envelope/?sentry_key=${u.username}&sentry_version=7`, dsn };
  } catch {
    return null;
  }
}

// лениво: тесты меняют SENTRY_DSN после импорта; в проде секрет не меняется, пока изолят жив
let target: ReturnType<typeof parseDsn> | undefined;
const dsnTarget = () => (target ??= parseDsn(Deno.env.get('SENTRY_DSN')));
/** Только для тестов: перечитать SENTRY_DSN */
export const resetSentryForTests = (): void => {
  target = undefined;
};

type Handler = (req: Request) => Response | Promise<Response>;

interface Frame {
  readonly function?: string;
  readonly filename: string;
  readonly lineno?: number;
  readonly colno?: number;
}

/** Стек V8 → кадры Sentry (снизу вверх, как он ждёт) */
function frames(stack: string | undefined): Frame[] {
  const out: Frame[] = [];
  for (const line of (stack ?? '').split('\n').slice(1)) {
    const m = /at (?:(.+?) \()?(.+?):(\d+):(\d+)\)?$/.exec(line.trim());
    if (m?.[2]) out.push({ function: m[1], filename: m[2], lineno: Number(m[3]), colno: Number(m[4]) });
  }
  return out.reverse();
}

async function report(fn: string, req: Request, error: unknown, extra?: Record<string, unknown>): Promise<void> {
  const target = dsnTarget();
  if (!target) return;
  const err = error instanceof Error ? error : new Error(String(error));
  const eventId = crypto.randomUUID().replaceAll('-', '');
  const event = {
    event_id: eventId,
    timestamp: Date.now() / 1000,
    platform: 'javascript',
    level: 'error',
    environment: 'edge',
    tags: { function: fn, method: req.method },
    contexts: extra ? { response: extra } : undefined,
    exception: { values: [{ type: err.name, value: err.message, stacktrace: { frames: frames(err.stack) } }] },
  };
  const body = [
    JSON.stringify({ event_id: eventId, sent_at: new Date().toISOString(), dsn: target.dsn }),
    JSON.stringify({ type: 'event' }),
    JSON.stringify(event),
  ].join('\n');
  try {
    // изолят могут заморозить сразу после ответа — ждём отправку, но не дольше 2 с
    await fetch(target.url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-sentry-envelope' },
      body,
      signal: AbortSignal.timeout(2000),
    });
  } catch {
    /* Sentry недоступен — ответ пользователю важнее */
  }
}

/** Ошибку, пойманную внутри функции (она сама ответила клиенту), тоже можно отправить */
export const captureError = (fn: string, req: Request, error: unknown): Promise<void> => report(fn, req, error);

export function serve(fn: string, handler: Handler): void {
  Deno.serve(withReporting(fn, handler));
}

/** Обёртка обработчика: исключение → 500 { code: 'server' }, любой 5xx → отчёт. Отдельно от serve — для тестов */
export function withReporting(fn: string, handler: Handler): (req: Request) => Promise<Response> {
  return async (req) => {
    try {
      const res = await handler(req);
      if (res.status >= 500) {
        // код ошибки из { error, code } — для группировки; сам текст может нести детали запроса, его не шлём
        const code = await res.clone().json().then((b: { code?: unknown }) => String(b.code ?? ''), () => '');
        await report(fn, req, new Error(`${fn}: HTTP ${res.status}${code ? ` (${code})` : ''}`), { status: res.status, code });
      }
      return res;
    } catch (e) {
      await report(fn, req, e);
      return new Response(JSON.stringify({ error: 'internal error', code: 'server' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
      });
    }
  };
}
