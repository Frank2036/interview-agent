import { NextRequest, NextResponse } from 'next/server';
import { requireAdminRole, verifyRequestRole } from '@/lib/auth';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { auditLog, getClientIp } from '@/lib/audit';

/** 获取用户列表 */
export async function GET(request: NextRequest) {
  const adminCheck = await requireAdminRole(request);
  if (adminCheck instanceof Response) return adminCheck;

  try {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('users')
      .select('id, username, display_name, role, created_at')
      .order('created_at', { ascending: true });

    if (error) {
      return NextResponse.json({ error: '查询用户列表失败' }, { status: 500 });
    }

    return NextResponse.json({ success: true, data });
  } catch (err) {
    console.error('[Users] 查询异常:', err);
    return NextResponse.json({ error: '查询用户列表失败' }, { status: 500 });
  }
}

/** 新增用户 */
export async function POST(request: NextRequest) {
  const adminCheck = await requireAdminRole(request);
  if (adminCheck instanceof Response) return adminCheck;

  try {
    const body = await request.json();
    const { username, display_name, role } = body;

    if (!username || typeof username !== 'string' || username.trim().length < 2) {
      return NextResponse.json({ error: '用户名至少2个字符' }, { status: 400 });
    }

    if (role && !['admin', 'viewer', 'manager'].includes(role)) {
      return NextResponse.json({ error: '角色只能是 admin、viewer 或 manager' }, { status: 400 });
    }

    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('users')
      .insert({
        username: username.trim(),
        display_name: display_name?.trim() || null,
        role: role || 'viewer',
      })
      .select('id, username, display_name, role, created_at')
      .single();

    if (error) {
      if (error.code === '23505') {
        return NextResponse.json({ error: '用户名已存在' }, { status: 409 });
      }
      return NextResponse.json({ error: '新增用户失败' }, { status: 500 });
    }

    const authResult = await verifyRequestRole(request);
    auditLog({
      action: 'create',
      resource: 'user',
      resource_id: data.id,
      username: authResult?.username,
      role: authResult?.role || 'admin',
      ip: getClientIp(request),
      detail: { username: data.username, display_name: data.display_name, role: data.role },
    });

    return NextResponse.json({ success: true, data });
  } catch (err) {
    console.error('[Users] 新增异常:', err);
    return NextResponse.json({ error: '新增用户失败' }, { status: 500 });
  }
}
