import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { requireAuth, requireAdminRole } from '@/lib/auth';

// UUID 格式校验
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// 字段最大长度
const MAX_TITLE_LENGTH = 256;
const MAX_CATEGORY_LENGTH = 128;
const MAX_TEXT_LENGTH = 10000;

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const [auth, authErr] = await requireAuth(request);
  if (authErr) return authErr;
  void auth;
  try {
    const { id } = await params;
    const client = getSupabaseClient();

    const { data, error } = await client
      .from('interview_questions')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (error) throw new Error(`查询失败: ${error.message}`);
    if (!data) {
      return NextResponse.json({ success: false, error: '问题不存在' }, { status: 404 });
    }

    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error('获取问题详情失败:', error);
    return NextResponse.json({ success: false, error: (error as Error).message }, { status: 500 });
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const adminCheck = await requireAdminRole(request);
  if (adminCheck instanceof Response) return adminCheck;
  try {
    const { id } = await params;
    const client = getSupabaseClient();
    const body = await request.json();

    const updateData: Record<string, unknown> = { updated_at: new Date().toISOString() };

    if (body.category !== undefined) updateData.category = String(body.category).trim().substring(0, MAX_CATEGORY_LENGTH);
    if (body.section !== undefined) updateData.section = String(body.section).trim().substring(0, MAX_CATEGORY_LENGTH);
    if (body.categoryOrder !== undefined) updateData.category_order = Number(body.categoryOrder) || 1;
    if (body.questionOrder !== undefined) updateData.question_order = Number(body.questionOrder) || 1;
    if (body.title !== undefined) updateData.title = String(body.title).trim().substring(0, MAX_TITLE_LENGTH);
    if (body.question !== undefined) updateData.question = body.question ? String(body.question).substring(0, MAX_TEXT_LENGTH) : null;
    if (body.concept !== undefined) updateData.concept = body.concept ? String(body.concept).substring(0, MAX_TEXT_LENGTH) : null;
    if (body.example !== undefined) updateData.example = body.example ? String(body.example).substring(0, MAX_TEXT_LENGTH) : null;
    if (body.hasRating !== undefined) updateData.has_rating = Boolean(body.hasRating);

    const { data, error } = await client
      .from('interview_questions')
      .update(updateData)
      .eq('id', id)
      .select()
      .single();

    if (error) throw new Error(`更新失败: ${error.message}`);

    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error('更新问题失败:', error);
    return NextResponse.json({ success: false, error: (error as Error).message }, { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const adminCheck = await requireAdminRole(request);
  if (adminCheck instanceof Response) return adminCheck;
  try {
    const { id } = await params;

    if (!UUID_REGEX.test(id)) {
      return NextResponse.json({ success: false, error: '非法的问题ID' }, { status: 400 });
    }

    const client = getSupabaseClient();

    const { data, error } = await client
      .from('interview_questions')
      .delete()
      .eq('id', id)
      .select()
      .single();

    if (error) throw new Error(`删除失败: ${error.message}`);

    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error('删除问题失败:', error);
    return NextResponse.json({ success: false, error: (error as Error).message }, { status: 500 });
  }
}
