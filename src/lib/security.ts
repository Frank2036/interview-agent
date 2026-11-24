/**
 * 密级体系工具
 * 
 * 三级密级：public(公开) / internal(内部) / confidential(保密)
 * - public: 所有人可见（含未登录访客）
 * - internal: 登录用户可见
 * - confidential: 需授权的管理层可见
 */

import type { UserRole } from './auth';

export type SecurityLevel = 'public' | 'internal' | 'confidential';

export const SECURITY_LEVELS: Record<SecurityLevel, { label: string; color: string; order: number }> = {
  public: { label: '公开', color: '#22c55e', order: 0 },
  internal: { label: '内部', color: '#eab308', order: 1 },
  confidential: { label: '保密', color: '#ef4444', order: 2 },
};

/** 获取密级标签 */
export function getSecurityLabel(level: SecurityLevel): string {
  return SECURITY_LEVELS[level]?.label || level;
}

/** 获取密级颜色 */
export function getSecurityColor(level: SecurityLevel): string {
  return SECURITY_LEVELS[level]?.color || '#64748b';
}

/**
 * 将用户角色映射为可访问的最高密级
 * admin → confidential, manager/viewer → internal
 */
export function roleToSecurityLevel(role: UserRole): SecurityLevel {
  return role === 'admin' ? 'confidential' : 'internal';
}

/**
 * 获取指定角色可访问的密级列表（用于后端查询过滤）
 * admin → ['public', 'internal', 'confidential']
 * manager/viewer → ['public', 'internal']
 */
export function accessibleLevels(role: UserRole): SecurityLevel[] {
  return role === 'admin'
    ? ['public', 'internal', 'confidential']
    : ['public', 'internal'];
}

/**
 * 判断当前用户是否可访问指定密级的内容
 * @param contentLevel 内容密级
 * @param userLevel 用户可访问的最高密级（未登录=null，普通用户=internal，管理员=confidential）
 */
export function canAccess(contentLevel: SecurityLevel, userLevel: SecurityLevel | null): boolean {
  if (contentLevel === 'public') return true;
  if (!userLevel) return false;
  if (contentLevel === 'internal') return userLevel === 'internal' || userLevel === 'confidential';
  if (contentLevel === 'confidential') return userLevel === 'confidential';
  return false;
}

/**
 * 从列表中过滤掉用户无权访问的内容
 */
export function filterBySecurityLevel<T extends { security_level: SecurityLevel }>(
  items: T[],
  userLevel: SecurityLevel | null
): T[] {
  return items.filter(item => canAccess(item.security_level, userLevel));
}
