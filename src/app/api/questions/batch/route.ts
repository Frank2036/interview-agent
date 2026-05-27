import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { requireAdminRole } from '@/lib/auth';

/**
 * POST /api/questions/batch
 * 批量更新问题的排序/分类
 * body: { updates: [{ id, categoryOrder?, questionOrder?, category?, section? }] }
 */
export async function POST(request: NextRequest) {
  const adminCheck = await requireAdminRole(request);
  if (adminCheck instanceof Response) return adminCheck;
  try {
    const client = getSupabaseClient();
    const body = await request.json();

    if (!Array.isArray(body.updates)) {
      return NextResponse.json({ success: false, error: 'updates必须是数组' }, { status: 400 });
    }

    if (body.updates.length > 500) {
      return NextResponse.json({ success: false, error: '单次更新不能超过500条' }, { status: 400 });
    }

    const results: { id: string; success: boolean }[] = [];

    for (const update of body.updates) {
      if (!update.id) continue;

      const updateData: Record<string, unknown> = { updated_at: new Date().toISOString() };
      if (update.categoryOrder !== undefined) updateData.category_order = Number(update.categoryOrder);
      if (update.questionOrder !== undefined) updateData.question_order = Number(update.questionOrder);
      if (update.category !== undefined) updateData.category = String(update.category).trim();
      if (update.section !== undefined) updateData.section = String(update.section).trim();

      const { error } = await client
        .from('interview_questions')
        .update(updateData)
        .eq('id', update.id);

      results.push({ id: update.id, success: !error });
    }

    return NextResponse.json({ success: true, data: results });
  } catch (error) {
    console.error('批量更新失败:', error);
    return NextResponse.json({ success: false, error: (error as Error).message }, { status: 500 });
  }
}
