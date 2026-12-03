// supabase/functions/_shared/sentry.ts — ошибки Edge Functions в Sentry. `serve(name, handler)` вместо `Deno.serve`.
// Секрет функций SENTRY_DSN не задан → Sentry выключен, поведение то же, что у Deno.serve.
// Ловит: необработанное исключение (→ 500 { error, code: 'server' }) и любой ответ 5xx, который функция вернула сама.
// Персональных данных не шлём: ни запроса (там initData, токены), ни тела — только имя функции, метод и код ошибки.
import * as Sentry from 'npm:@sentry/deno@11.22.0';

const dsn = Deno.env.get('SENTRY_DSN');
if (dsn) {
  Sentry.init({
    dsn,
    // в Edge один изолят обслуживает много запросов: глобальные интеграции смешали бы их контекст
    defaultIntegrations: false,
    tracesSampleRate: 0,
    environment: 'edge',
  });
}

type Handler = (req: Request) => Response | Promise<Response>;

async function report(fn: string, req: Request, error: unknown, extra?: Record<string, unknown>): Promise<void> {
  if (!dsn) return;
  Sentry.withScope((scope) => {
    scope.setTag('function', fn);
    scope.setTag('method', req.method);
    if (extra) scope.setContext('response', extra);
    Sentry.captureException(error);
  });
  await Sentry.flush(2000); // изолят могут заморозить сразу после ответа — отправить до него
}

/** Ошибку, пойманную внутри функции (она сама ответила клиенту), тоже можно отправить */
export const captureError = (fn: string, req: Request, error: unknown): Promise<void> => report(fn, req, error);

export function serve(fn: string, handler: Handler): void {
  Deno.serve(async (req) => {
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
  });
}
