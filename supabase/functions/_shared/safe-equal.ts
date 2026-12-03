// supabase/functions/_shared/safe-equal.ts — сравнение секретов без утечки по времени.
// `a === b` выходит на первом несовпавшем символе: по времени ответа секрет можно подбирать посимвольно.

/** true, если строки равны; время зависит только от длины, а не от места первого расхождения */
export function safeEqual(a: string, b: string): boolean {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

/**
 * Пришедший секрет (заголовок, сегмент пути) совпал с ожидаемым.
 * Пустой ожидаемый секрет — всегда false: не заданный в Vault секрет не должен пускать запрос без заголовка.
 */
export function secretMatches(given: string | null | undefined, expected: string): boolean {
  return expected.length > 0 && typeof given === 'string' && safeEqual(given, expected);
}
