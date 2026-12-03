// apps/web/src/shared/lib/memory-cache.ts — кэш в памяти вкладки с TTL и группами сброса.
// Только для ускорения: всё, что лежит здесь, можно потерять (перезагрузка) — данные всегда перечитываются из сети.
// Группа — «что поменялось»: правка программы сбрасывает всё, что от неё зависит, из любого слоя.
export type CacheGroup = 'program';

const all = new Set<MemoryCache<unknown>>();

export class MemoryCache<V> {
  private readonly map = new Map<string, { readonly value: V; readonly at: number }>();

  constructor(private readonly ttlMs: number, readonly group: CacheGroup | null = null) {
    all.add(this as MemoryCache<unknown>);
  }

  get(key: string): V | null {
    const hit = this.map.get(key);
    if (!hit) return null;
    if (Date.now() - hit.at > this.ttlMs) {
      this.map.delete(key);
      return null;
    }
    return hit.value;
  }

  set(key: string, value: V): void {
    this.map.set(key, { value, at: Date.now() });
  }

  clear(): void {
    this.map.clear();
  }
}

/** После записи: всё, что зависит от группы, перечитается из сети */
export function invalidateCaches(group: CacheGroup): void {
  for (const c of all) if (c.group === group) c.clear();
}

/** Выход из аккаунта: чужих данных в памяти не остаётся */
export function clearMemoryCaches(): void {
  for (const c of all) c.clear();
}
