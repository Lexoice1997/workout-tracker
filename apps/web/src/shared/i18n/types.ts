// apps/web/src/shared/i18n/types.ts — форма словарей. Русский — эталон: en и uz обязаны повторить все его ключи
export type Lang = 'ru' | 'en' | 'uz' | 'kaa';

/** Строка, зависящая от числа: «1 неделя», «2 недели», «5 недель». {n} в тексте подставится */
export interface Plural {
  readonly one: string;
  readonly few?: string;  // ru
  readonly many?: string; // ru
  readonly other: string;
}

/** Перевод того же словаря: те же ключи, свои строки. Не хватает ключа — ошибка компиляции */
export type Translation<T> = {
  readonly [K in keyof T]: T[K] extends string ? string : T[K] extends Plural ? Plural : Translation<T[K]>;
};

/** 'today.greeting' | 'nav.profile' | … — все ключи словаря через точку */
export type Paths<T, P extends string = ''> = {
  [K in keyof T & string]: T[K] extends string | Plural ? `${P}${K}` : Paths<T[K], `${P}${K}.`>;
}[keyof T & string];

export type Params = Readonly<Record<string, string | number>>;
