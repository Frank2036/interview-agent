'use client';

import { useState, useEffect, useCallback } from 'react';
import { request } from '@/lib/api';

/**
 * 通用数据加载 hook
 * 统一管理 loading / error / data 状态，消除页面间重复的 useState + useCallback + useEffect 模式
 *
 * @param url API 路径（如 '/dashboard'）
 * @param options.autoLoad 是否自动加载（默认 true）
 * @param options.dependencies 重新加载的依赖项（默认 []）
 *
 * @example
 * // 基础用法：自动加载
 * const { data, loading, error, reload } = useApi<DashboardData>('/dashboard');
 *
 * // 手动加载（不自动触发）
 * const { data, loading, reload } = useApi<Stats>('/stats', { autoLoad: false });
 *
 * // 依赖项变化时重新加载
 * const { data } = useApi<Data>(`/api?id=${id}`, { dependencies: [id] });
 */
export function useApi<T>(
  url: string,
  options: {
    autoLoad?: boolean;
    dependencies?: unknown[];
  } = {}
) {
  const { autoLoad = true, dependencies = [] } = options;

  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(autoLoad);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await request<T>(url);
    if (res.success && res.data) {
      setData(res.data);
    } else {
      setError(res.error || '加载失败');
    }
    setLoading(false);
    return res;
  }, [url]);

  useEffect(() => {
    if (autoLoad) {
      load();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoLoad, ...dependencies]);

  return { data, loading, error, reload: load, setData };
}
