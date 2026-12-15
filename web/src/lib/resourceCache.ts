/**
 * Session-scoped client resource cache so routes reuse loaded data across
 * navigation and only re-fetch when invalidated by a mutation or manual refresh.
 */
const cache = new Map<string, unknown>();

export function readCache<T>(key: string): T | null {
  if (!cache.has(key)) return null;
  return cache.get(key) as T;
}

export function writeCache<T>(key: string, value: T): void {
  cache.set(key, value);
}

export function invalidateCache(prefixOrKey: string): void {
  if (cache.has(prefixOrKey)) {
    cache.delete(prefixOrKey);
  }
  for (const existingKey of Array.from(cache.keys())) {
    if (existingKey.startsWith(prefixOrKey)) {
      cache.delete(existingKey);
    }
  }
}

export function clearAllCache(): void {
  cache.clear();
}
