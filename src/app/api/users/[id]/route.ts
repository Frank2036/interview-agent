import { NextRequest, NextResponse } from 'next/server';
import { requireAdminRole, verifyRequestRole } from '@/lib/auth';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { auditLog, getClientIp } from '@/lib/audit';

/** 更新用户 */
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const adminCheck = await requireAdminRole(request);
  if (adminCheck instanceof Response) return adminCheck;

  try {
    const { id } = await params;
    const body = await request.json();
    const { display_name, role } = body;

    const updates: Record<string, string> = {};
    if (display_name !== undefined) updates.display_name = display_name?.trim() || '';
    if (role !== undefined) {
      if (role !== 'admin' && role !== 'viewer' && role !== 'manager') {
        return NextResponse.json({ error: '角色只能是 admin、viewer 或 manager' }, { status: 400 });
      }
      updates.role = role;
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json({ error: '没有需要更新的字段' }, { status: 400 });
    }

    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('users')
      .update(updates)
      .eq('id', id)
      .select('id, username, display_name, role, created_at')
      .single();

    if (error) {
      return NextResponse.json({ error: '更新用户失败' }, { status: 500 });
    }

    const authResult = await verifyRequestRole(request);
    auditLog({
      action: 'update',
      resource: 'user',
      resource_id: id,
      username: authResult?.username,
      role: authResult?.role || 'admin',
      ip: getClientIp(request),
      detail: updates,
    });

    return NextResponse.json({ success: true, data });
  } catch (err) {
    console.error('[Users] 更新异常:', err);
    return NextResponse.json({ error: '更新用户失败' }, { status: 500 });
  }
}

/** 删除用户 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const adminCheck = await requireAdminRole(request);
  if (adminCheck instanceof Response) return adminCheck;

  try {
    const { id } = await params;

    const supabase = getSupabaseClient();
    const { error } = await supabase
      .from('users')
      .delete()
      .eq('id', id);

    if (error) {
      return NextResponse.json({ error: '删除用户失败' }, { status: 500 });
    }

    const authResult = await verifyRequestRole(request);
    auditLog({
      action: 'delete',
      resource: 'user',
      resource_id: id,
      username: authResult?.username,
      role: authResult?.role || 'admin',
      ip: getClientIp(request),
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('[Users] 删除异常:', err);
    return NextResponse.json({ error: '删除用户失败' }, { status: 500 });
  }
}
