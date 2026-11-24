import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { requireAuth, requireManagerOrAdmin } from '@/lib/auth';
import { accessibleLevels } from '@/lib/security';
import { auditLog, getClientIp } from '@/lib/audit';
import { clearCache, CACHE_KEYS } from '@/lib/cache';
import type { UserRole } from '@/lib/auth';

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const [auth, authErr] = await requireAuth(request);
  if (authErr) return authErr;
  try {
    const { id } = await params;
    const levels = accessibleLevels(auth.role);
    const client = getSupabaseClient();
    const { data, error } = await client.from('vendors').select('*').eq('id', id).in('security_level', levels).single();
    if (error) throw new Error(`查询失败: ${error.message}`);
    if (!data) return NextResponse.json({ success: false, error: '未找到该供应商' }, { status: 404 });
    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error('获取供应商详情失败:', error);
    return NextResponse.json({ success: false, error: (error as Error).message }, { status: 500 });
  }
}

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const adminCheck = await requireManagerOrAdmin(request);
  if (adminCheck instanceof Response) return adminCheck;
  try {
    const { id } = await params;
    const client = getSupabaseClient();
    const body = await request.json();

    const updateData: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (body.company_name !== undefined) updateData.company_name = body.company_name.trim();
    if (body.qualification !== undefined) updateData.qualification = body.qualification?.trim() || null;
    if (body.field !== undefined) updateData.field = body.field?.trim() || null;
    if (body.contact_person !== undefined) updateData.contact_person = body.contact_person?.trim() || null;
    if (body.contact_phone !== undefined) updateData.contact_phone = body.contact_phone?.trim() || null;
    if (body.contact_email !== undefined) updateData.contact_email = body.contact_email?.trim() || null;
    if (body.ratings !== undefined) updateData.ratings = body.ratings;
    // 确保 tags 是数组格式，Supabase varchar[] 需要原生数组
    if (body.tags !== undefined) {
      updateData.tags = Array.isArray(body.tags) ? body.tags : (typeof body.tags === 'string' ? [body.tags] : []);
    }
    if (body.cases !== undefined) updateData.cases = body.cases?.trim() || null;
    if (body.description !== undefined) updateData.description = body.description?.trim() || null;
    if (body.core_products !== undefined) updateData.core_products = body.core_products?.trim() || null;
    if (body.core_advantages !== undefined) updateData.core_advantages = body.core_advantages?.trim() || null;
    if (body.rating_basis !== undefined) updateData.rating_basis = body.rating_basis?.trim() || null;
    if (body.security_level !== undefined) updateData.security_level = body.security_level;

    console.info(`[Vendors] PUT id=${id} | fields: ${Object.keys(updateData).join(',')} | tags: ${JSON.stringify(updateData.tags)}`);

    const { data, error } = await client.from('vendors').update(updateData).eq('id', id).select().single();
    if (error) {
      console.error(`[Vendors] PUT失败 id=${id} | error: ${error.message} | code: ${error.code}`);
      throw new Error(`更新失败: ${error.message}`);
    }

    console.info(`[Vendors] PUT成功 id=${id} | company: ${data?.company_name}`);
    auditLog({ action: 'update', resource: 'vendors', resource_id: id, username: adminCheck.username, role: adminCheck.role, ip: getClientIp(request) });
    clearCache(CACHE_KEYS.DASHBOARD);
    clearCache(`${CACHE_KEYS.DASHBOARD}:lite`);
    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error('[Vendors] PUT异常:', error);
    return NextResponse.json({ success: false, error: (error as Error).message }, { status: 500 });
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const adminCheck = await requireManagerOrAdmin(request);
  if (adminCheck instanceof Response) return adminCheck;
  try {
    const { id } = await params;
    const client = getSupabaseClient();
    const { error } = await client.from('vendors').delete().eq('id', id);
    if (error) throw new Error(`删除失败: ${error.message}`);
    auditLog({ action: 'delete', resource: 'vendors', resource_id: id, username: adminCheck.username, role: adminCheck.role, ip: getClientIp(request) });
    clearCache(CACHE_KEYS.DASHBOARD);
    clearCache(`${CACHE_KEYS.DASHBOARD}:lite`);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('删除供应商失败:', error);
    return NextResponse.json({ success: false, error: (error as Error).message }, { status: 500 });
  }
}
