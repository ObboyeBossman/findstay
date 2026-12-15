/**
 * Session-scoped client resource cache (in-memory + sessionStorage mirror)
 * so routes reuse loaded data across navigation and browser reloads, and only
 * re-fetch when expired, invalidated by a mutation, or manually refreshed.
 */
const STORAGE_PREFIX = 'findstay:rc:';
const SESSION_TTL_MS = 5 * 60 * 1000;

interface StoredCacheEntry<T> {
  v: T;
  ts: number;
}

const cache = new Map<string, unknown>();

function getStorage(): Storage | null {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return null;
    return window.sessionStorage;
  } catch {
    return null;
  }
}

export function readCache<T>(key: string): T | null {
  if (cache.has(key)) {
    return cache.get(key) as T;
  }

  const storage = getStorage();
  if (!storage) return null;

  try {
    const raw = storage.getItem(`${STORAGE_PREFIX}${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredCacheEntry<T>;
    if (!parsed || typeof parsed.ts !== 'number') {
      storage.removeItem(`${STORAGE_PREFIX}${key}`);
      return null;
    }
    if (Date.now() - parsed.ts > SESSION_TTL_MS) {
      storage.removeItem(`${STORAGE_PREFIX}${key}`);
      return null;
    }
    cache.set(key, parsed.v);
    return parsed.v;
  } catch {
    return null;
  }
}

export function writeCache<T>(key: string, value: T): void {
  cache.set(key, value);

  const storage = getStorage();
  if (!storage) return;

  try {
    const entry: StoredCacheEntry<T> = { v: value, ts: Date.now() };
    storage.setItem(`${STORAGE_PREFIX}${key}`, JSON.stringify(entry));
  } catch {
    // Ignore storage quota / private-mode errors
  }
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

  const storage = getStorage();
  if (!storage) return;

  try {
    const exactStorageKey = `${STORAGE_PREFIX}${prefixOrKey}`;
    const keysToRemove: string[] = [];
    for (let i = 0; i < storage.length; i += 1) {
      const k = storage.key(i);
      if (k && (k === exactStorageKey || k.startsWith(exactStorageKey))) {
        keysToRemove.push(k);
      }
    }
    keysToRemove.forEach((k) => storage.removeItem(k));
  } catch {
    // Ignore storage errors
  }
}

export function clearAllCache(): void {
  cache.clear();

  const storage = getStorage();
  if (!storage) return;

  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < storage.length; i += 1) {
      const k = storage.key(i);
      if (k && k.startsWith(STORAGE_PREFIX)) {
        keysToRemove.push(k);
      }
    }
    keysToRemove.forEach((k) => storage.removeItem(k));
  } catch {
    // Ignore storage errors
  }
}
