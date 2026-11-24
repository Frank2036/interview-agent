import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { requireAuth, requireManagerOrAdmin } from '@/lib/auth';
import { accessibleLevels } from '@/lib/security';
import { auditLog, getClientIp } from '@/lib/audit';
import { clearCache, CACHE_KEYS } from '@/lib/cache';

export async function GET(request: NextRequest) {
  const [auth, authErr] = await requireAuth(request);
  if (authErr) return authErr;
  try {
    const client = getSupabaseClient();
    const levels = accessibleLevels(auth.role);
    const { data, error } = await client.from('experts').select('*').in('security_level', levels).order('created_at', { ascending: false });
    if (error) throw new Error(`查询失败: ${error.message}`);
    return NextResponse.json({ success: true, data: data || [] });
  } catch (error) {
    console.error('获取专家列表失败:', error);
    return NextResponse.json({ success: false, error: (error as Error).message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const adminCheck = await requireManagerOrAdmin(request);
  if (adminCheck instanceof Response) return adminCheck;
  try {
    const client = getSupabaseClient();
    const body = await request.json();

    if (!body.name || typeof body.name !== 'string' || body.name.trim().length === 0) {
      return NextResponse.json({ success: false, error: '姓名为必填项' }, { status: 400 });
    }

    const insertData: Record<string, unknown> = {
      name: body.name.trim(),
      organization: body.organization?.trim() || null,
      title: body.title?.trim() || null,
      field: body.field?.trim() || null,
      contact_phone: body.contact_phone?.trim() || null,
      contact_email: body.contact_email?.trim() || null,
      ratings: body.ratings || {},
      tags: Array.isArray(body.tags) ? body.tags : (typeof body.tags === 'string' ? [body.tags] : []),
      project_experience: body.project_experience?.trim() || null,
      description: body.description?.trim() || null,
      security_level: body.security_level || 'internal',
    };

    const { data, error } = await client.from('experts').insert(insertData).select().single();
    if (error) throw new Error(`创建失败: ${error.message}`);

    auditLog({ action: 'create', resource: 'experts', resource_id: data?.id, username: adminCheck.username, role: adminCheck.role, ip: getClientIp(request) });
    clearCache(CACHE_KEYS.DASHBOARD);
    clearCache(`${CACHE_KEYS.DASHBOARD}:lite`);
    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error('创建专家失败:', error);
    return NextResponse.json({ success: false, error: (error as Error).message }, { status: 500 });
  }
}
