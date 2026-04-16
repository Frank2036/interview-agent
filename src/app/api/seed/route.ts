import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { SEED_QUESTIONS, SEED_VERSION } from '@/lib/seed-data';

// GET: 检查种子数据版本
export async function GET() {
  try {
    const client = getSupabaseClient();
    const { data, error } = await client
      .from('interview_questions')
      .select('category, section, category_order, question_order, title, has_priority, priority');

    if (error) throw new Error(`查询失败: ${error.message}`);

    // 检测是否需要更新：旧版数据特征
    const needsUpdate = data.some(q =>
      q.has_priority === true ||
      q.priority !== null ||
      q.category === '工作背景与职责' ||
      q.category === '规划设计咨询能力' ||
      q.category?.startsWith('技术能力-') ||
      q.category === '发展意愿与培训需求' ||
      q.category === '其他建议'
    );

    return NextResponse.json({
      success: true,
      currentCount: data.length,
      seedVersion: SEED_VERSION,
      seedCount: SEED_QUESTIONS.length,
      needsUpdate,
      categories: [...new Set(data.map(q => q.category))],
    });
  } catch (error) {
    console.error('检查种子数据失败:', error);
    return NextResponse.json({ success: false, error: (error as Error).message }, { status: 500 });
  }
}

// POST: 重置问题数据为最新种子版本
export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const force = body.force === true;

    const client = getSupabaseClient();

    // 检查是否需要更新
    if (!force) {
      const { data: existing } = await client
        .from('interview_questions')
        .select('category, has_priority, priority')
        .limit(50);

      const needsUpdate = existing?.some(q =>
        q.has_priority === true ||
        q.priority !== null ||
        q.category === '工作背景与职责' ||
        q.category?.startsWith('技术能力-')
      );

      if (!needsUpdate && existing && existing.length === SEED_QUESTIONS.length) {
        return NextResponse.json({
          success: true,
          message: '数据已是最新版本，无需更新',
          currentCount: existing.length,
        });
      }
    }

    // 清空旧数据
    const { error: deleteError } = await client
      .from('interview_questions')
      .delete()
      .neq('id', '00000000-0000-0000-0000-000000000000');

    if (deleteError) {
      console.error('清空旧数据失败:', deleteError);
      return NextResponse.json({ success: false, error: `清空旧数据失败: ${deleteError.message}` }, { status: 500 });
    }

    // 插入新种子数据
    const { data, error } = await client
      .from('interview_questions')
      .insert(SEED_QUESTIONS)
      .select();

    if (error) {
      throw new Error(`导入种子数据失败: ${error.message}`);
    }

    return NextResponse.json({
      success: true,
      message: `已更新到 ${SEED_VERSION}，共 ${data.length} 条问题`,
      seedVersion: SEED_VERSION,
      count: data.length,
    });
  } catch (error) {
    console.error('重置种子数据失败:', error);
    return NextResponse.json({ success: false, error: (error as Error).message }, { status: 500 });
  }
}
