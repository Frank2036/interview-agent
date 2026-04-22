import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';

export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const client = getSupabaseClient();
    const { data, error } = await client.from('experts').select('*').eq('id', id).single();
    if (error) throw new Error(`查询失败: ${error.message}`);
    if (!data) return NextResponse.json({ success: false, error: '未找到该专家' }, { status: 404 });
    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error('获取专家详情失败:', error);
    return NextResponse.json({ success: false, error: (error as Error).message }, { status: 500 });
  }
}

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const client = getSupabaseClient();
    const body = await request.json();

    const updateData: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (body.name !== undefined) updateData.name = body.name.trim();
    if (body.organization !== undefined) updateData.organization = body.organization?.trim() || null;
    if (body.title !== undefined) updateData.title = body.title?.trim() || null;
    if (body.field !== undefined) updateData.field = body.field?.trim() || null;
    if (body.contact_phone !== undefined) updateData.contact_phone = body.contact_phone?.trim() || null;
    if (body.contact_email !== undefined) updateData.contact_email = body.contact_email?.trim() || null;
    if (body.ratings !== undefined) updateData.ratings = body.ratings;
    if (body.tags !== undefined) updateData.tags = body.tags;
    if (body.project_experience !== undefined) updateData.project_experience = body.project_experience?.trim() || null;
    if (body.description !== undefined) updateData.description = body.description?.trim() || null;
    if (body.security_level !== undefined) updateData.security_level = body.security_level;

    const { data, error } = await client.from('experts').update(updateData).eq('id', id).select().single();
    if (error) throw new Error(`更新失败: ${error.message}`);

    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error('更新专家失败:', error);
    return NextResponse.json({ success: false, error: (error as Error).message }, { status: 500 });
  }
}

export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const client = getSupabaseClient();
    const { error } = await client.from('experts').delete().eq('id', id);
    if (error) throw new Error(`删除失败: ${error.message}`);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('删除专家失败:', error);
    return NextResponse.json({ success: false, error: (error as Error).message }, { status: 500 });
  }
}
