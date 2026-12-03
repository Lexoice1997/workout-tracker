// supabase/functions/_shared/safe-equal.test.ts — сравнение секретов: никаких «пустой == пустой».
import { assert, assertFalse } from 'jsr:@std/assert@1.0.19';
import { safeEqual, secretMatches } from './safe-equal.ts';

const SECRET = 'a'.repeat(32);

Deno.test('safeEqual: равные строки', () => assert(safeEqual('abc', 'abc')));
Deno.test('safeEqual: разные строки той же длины', () => assertFalse(safeEqual('abc', 'abd')));
Deno.test('safeEqual: префикс секрета — не секрет', () => assertFalse(safeEqual('abc', 'abcd')));
Deno.test('safeEqual: юникод сравнивается по байтам', () => assertFalse(safeEqual('ё', 'е')));

Deno.test('secretMatches: верный секрет пускает', () => assert(secretMatches(SECRET, SECRET)));
Deno.test('secretMatches: нет заголовка — не пускает', () => assertFalse(secretMatches(null, SECRET)));
Deno.test('secretMatches: undefined — не пускает', () => assertFalse(secretMatches(undefined, SECRET)));
Deno.test('secretMatches: пустой заголовок — не пускает', () => assertFalse(secretMatches('', SECRET)));
Deno.test('secretMatches: секрет не задан — не пускает даже пустой заголовок', () => assertFalse(secretMatches('', '')));
Deno.test('secretMatches: секрет не задан — не пускает и без заголовка', () => assertFalse(secretMatches(null, '')));
