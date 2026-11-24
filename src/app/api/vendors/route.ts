import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { requireAuth, requireManagerOrAdmin } from '@/lib/auth';
import { accessibleLevels } from '@/lib/security';
import { auditLog, getClientIp } from '@/lib/audit';
import { clearCache, CACHE_KEYS } from '@/lib/cache';
import type { UserRole } from '@/lib/auth';

export async function GET(request: NextRequest) {
  const [auth, authErr] = await requireAuth(request);
  if (authErr) return authErr;
  try {
    const client = getSupabaseClient();
    const searchParams = request.nextUrl.searchParams;
    const keyword = searchParams.get('keyword');
    const field = searchParams.get('field');

    // 根据角色过滤密级
    const levels = accessibleLevels(auth.role);

    let query = client.from('vendors').select('*').in('security_level', levels).order('created_at', { ascending: false });

    if (keyword && keyword.length <= 128) {
      query = query.or(`company_name.ilike.%${keyword}%,field.ilike.%${keyword}%,qualification.ilike.%${keyword}%,core_products.ilike.%${keyword}%,core_advantages.ilike.%${keyword}%`);
    }
    if (field && field.length <= 128) {
      query = query.ilike('field', `%${field}%`);
    }

    const { data, error } = await query;
    if (error) throw new Error(`查询失败: ${error.message}`);

    return NextResponse.json({ success: true, data: data || [] });
  } catch (error) {
    console.error('获取供应商列表失败:', error);
    return NextResponse.json({ success: false, error: (error as Error).message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const adminCheck = await requireManagerOrAdmin(request);
  if (adminCheck instanceof Response) return adminCheck;
  try {
    const client = getSupabaseClient();
    const body = await request.json();

    if (!body.company_name || typeof body.company_name !== 'string' || body.company_name.trim().length === 0) {
      return NextResponse.json({ success: false, error: '公司名称为必填项' }, { status: 400 });
    }

    const insertData: Record<string, unknown> = {
      company_name: body.company_name.trim(),
      qualification: body.qualification?.trim() || null,
      field: body.field?.trim() || null,
      contact_person: body.contact_person?.trim() || null,
      contact_phone: body.contact_phone?.trim() || null,
      contact_email: body.contact_email?.trim() || null,
      ratings: body.ratings || {},
      tags: Array.isArray(body.tags) ? body.tags : (typeof body.tags === 'string' ? [body.tags] : []),
      cases: body.cases?.trim() || null,
      description: body.description?.trim() || null,
      core_products: body.core_products?.trim() || null,
      core_advantages: body.core_advantages?.trim() || null,
      rating_basis: body.rating_basis?.trim() || null,
      security_level: body.security_level || 'internal',
    };

    const { data, error } = await client.from('vendors').insert(insertData).select().single();
    if (error) throw new Error(`创建失败: ${error.message}`);

    auditLog({ action: 'create', resource: 'vendors', resource_id: data?.id, username: adminCheck.username, role: adminCheck.role, ip: getClientIp(request) });
    clearCache(CACHE_KEYS.DASHBOARD);
    clearCache(`${CACHE_KEYS.DASHBOARD}:lite`);
    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error('创建供应商失败:', error);
    return NextResponse.json({ success: false, error: (error as Error).message }, { status: 500 });
  }
}
