import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { requireAdminRole } from '@/lib/auth';

/**
 * DELETE /api/questions/category?name=xxx
 * 删除整个分类及其下所有问题
 */
export async function DELETE(request: NextRequest) {
  const adminCheck = await requireAdminRole(request);
  if (adminCheck instanceof Response) return adminCheck;
  try {
    const categoryName = request.nextUrl.searchParams.get('name');
    if (!categoryName) {
      return NextResponse.json({ success: false, error: '分类名称不能为空' }, { status: 400 });
    }

    const client = getSupabaseClient();

    // 删除该分类下所有问题
    const { data, error } = await client
      .from('interview_questions')
      .delete()
      .eq('category', categoryName)
      .select();

    if (error) throw new Error(`删除分类失败: ${error.message}`);

    return NextResponse.json({
      success: true,
      data: { message: `已删除分类"${categoryName}"下的 ${data?.length || 0} 个问题` },
    });
  } catch (error) {
    console.error('删除分类失败:', error);
    return NextResponse.json({ success: false, error: (error as Error).message }, { status: 500 });
  }
}

/**
 * PUT /api/questions/category
 * 重命名分类
 * body: { oldName, newName }
 */
export async function PUT(request: NextRequest) {
  try {
    const client = getSupabaseClient();
    const body = await request.json();

    if (!body.oldName || !body.newName) {
      return NextResponse.json({ success: false, error: '旧分类名和新分类名不能为空' }, { status: 400 });
    }

    if (body.oldName === body.newName) {
      return NextResponse.json({ success: true, data: { message: '分类名未变化' } });
    }

    // 更新该分类下所有问题的 category 和 section
    const { data, error } = await client
      .from('interview_questions')
      .update({
        category: body.newName.trim(),
        section: body.newName.trim(),
        updated_at: new Date().toISOString(),
      })
      .eq('category', body.oldName)
      .select();

    if (error) throw new Error(`重命名分类失败: ${error.message}`);

    return NextResponse.json({
      success: true,
      data: { message: `已将分类"${body.oldName}"重命名为"${body.newName}"，影响 ${data?.length || 0} 个问题` },
    });
  } catch (error) {
    console.error('重命名分类失败:', error);
    return NextResponse.json({ success: false, error: (error as Error).message }, { status: 500 });
  }
}
