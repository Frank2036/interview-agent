/**
 * 操作审计日志
 * 记录所有写操作（create/update/delete），用于安全追溯
 */
import { getSupabaseClient } from '@/storage/database/supabase-client';
import type { UserRole } from './auth';

export type AuditAction = 'create' | 'update' | 'delete';

interface AuditLogEntry {
  action: AuditAction;
  resource: string;
  resource_id?: string;
  username?: string;
  role: UserRole;
  ip?: string;
  detail?: Record<string, unknown>;
}

/**
 * 记录操作审计日志（异步，不阻塞业务逻辑）
 */
export function auditLog(entry: AuditLogEntry): void {
  // 异步写入，不 await，失败不影响业务
  writeAuditLog(entry).catch(err => {
    console.warn('审计日志写入失败:', err instanceof Error ? err.message : String(err));
  });
}

/**
 * 从 Request 中提取客户端 IP
 */
export function getClientIp(request: Request): string {
  return request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
    || request.headers.get('x-real-ip')
    || 'unknown';
}

async function writeAuditLog(entry: AuditLogEntry): Promise<void> {
  const client = getSupabaseClient();
  const { error } = await client.from('audit_logs').insert({
    action: entry.action,
    resource: entry.resource,
    resource_id: entry.resource_id || null,
    username: entry.username || null,
    role: entry.role,
    ip: entry.ip || null,
    detail: entry.detail || null,
  });
  if (error) {
    throw new Error(`审计日志写入失败: ${error.message}`);
  }
}
