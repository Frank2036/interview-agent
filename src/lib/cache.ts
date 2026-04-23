/**
 * 内存缓存工具
 * 
 * 用于缓存计算密集型 API 的结果，减少重复查询数据库。
 * 支持过期时间和主动清除。
 */

interface CacheEntry<T> {
  data: T;
  expireAt: number;
}

const DEFAULT_TTL = 5 * 60 * 1000; // 默认5分钟

const store = new Map<string, CacheEntry<unknown>>();

/**
 * 获取缓存，过期返回 null
 */
export function getCache<T>(key: string): T | null {
  const entry = store.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expireAt) {
    store.delete(key);
    return null;
  }
  return entry.data as T;
}

/**
 * 写入缓存
 */
export function setCache<T>(key: string, data: T, ttl: number = DEFAULT_TTL): void {
  store.set(key, { data, expireAt: Date.now() + ttl });
}

/**
 * 清除指定缓存
 */
export function clearCache(key: string): void {
  store.delete(key);
}

/**
 * 清除匹配模式的缓存（支持前缀匹配）
 */
export function clearCacheByPrefix(prefix: string): void {
  for (const key of store.keys()) {
    if (key.startsWith(prefix)) {
      store.delete(key);
    }
  }
}

/**
 * 清除所有缓存
 */
export function clearAllCache(): void {
  store.clear();
}

// 缓存 key 常量
export const CACHE_KEYS = {
  DASHBOARD: 'api:dashboard',
  KNOWLEDGE_STATS: 'api:knowledge-stats',
} as const;
