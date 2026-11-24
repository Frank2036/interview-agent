import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { requireAdminRole } from '@/lib/auth';

export async function GET(request: NextRequest) {
  const adminCheck = await requireAdminRole(request);
  if (adminCheck instanceof Response) return adminCheck;

  try {
    const { searchParams } = new URL(request.url);
    const resource = searchParams.get('resource');
    const limit = Math.min(parseInt(searchParams.get('limit') || '100'), 200);

    const client = getSupabaseClient();
    let query = client
      .from('audit_logs')
      .select('id, username, role, resource, resource_id, action, detail, ip, created_at')
      .order('created_at', { ascending: false })
      .limit(limit);

    if (resource) {
      query = query.eq('resource', resource);
    }

    const { data, error } = await query;

    if (error) {
      console.error('[AuditLogs] 查询失败:', error.message);
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, data: data || [] });
  } catch (err) {
    console.error('[AuditLogs] 查询异常:', err);
    return NextResponse.json({ success: false, error: '查询审计日志失败' }, { status: 500 });
  }
}
