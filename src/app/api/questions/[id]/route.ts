import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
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
  try {
    const { id } = await params;
    const client = getSupabaseClient();
    const body = await request.json();

    const updateData: Record<string, unknown> = { updated_at: new Date().toISOString() };

    if (body.category !== undefined) updateData.category = body.category;
    if (body.section !== undefined) updateData.section = body.section;
    if (body.categoryOrder !== undefined) updateData.category_order = body.categoryOrder;
    if (body.questionOrder !== undefined) updateData.question_order = body.questionOrder;
    if (body.title !== undefined) updateData.title = body.title;
    if (body.question !== undefined) updateData.question = body.question;
    if (body.concept !== undefined) updateData.concept = body.concept;
    if (body.example !== undefined) updateData.example = body.example;
    if (body.hasRating !== undefined) updateData.has_rating = body.hasRating;
    if (body.hasPriority !== undefined) updateData.has_priority = body.hasPriority;
    if (body.priority !== undefined) updateData.priority = body.priority;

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
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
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
