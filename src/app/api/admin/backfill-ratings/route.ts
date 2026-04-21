import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';

/**
 * POST /api/admin/backfill-ratings
 * 
 * 回填历史数据：从 score_table_md 解析评分，写入 answers.rating
 * 仅更新 answers 中 rating 为 null 或 0 的条目
 * 需要 Authorization header（与系统登录 token 一致）
 */
export async function POST(request: NextRequest) {
  // 验证认证
  const authHeader = request.headers.get('authorization');
  const token = authHeader?.replace('Bearer ', '');
  if (!token) {
    return NextResponse.json({ success: false, error: '需要认证' }, { status: 401 });
  }
  try {
    const client = getSupabaseClient();

    // 获取所有已完成且有打分表的记录
    const { data: records, error: recordsError } = await client
      .from('interview_records')
      .select('id, employee_name, answers, score_table_md')
      .eq('status', 'completed')
      .not('score_table_md', 'is', null);

    if (recordsError) throw new Error(`查询记录失败: ${recordsError.message}`);
    if (!records || records.length === 0) {
      return NextResponse.json({ success: true, message: '没有需要回填的记录', updated: 0 });
    }

    // 获取所有问题
    const { data: questions, error: questionsError } = await client
      .from('interview_questions')
      .select('id, title');

    if (questionsError) throw new Error(`查询问题失败: ${questionsError.message}`);

    // 构建 title → id 映射
    const titleToId = new Map<string, string>();
    for (const q of (questions || [])) {
      titleToId.set(q.title, q.id);
    }

    let totalUpdated = 0;
    const details: Array<{ id: string; name: string; ratingsBackfilled: number }> = [];

    for (const record of records) {
      const updatedAnswers = { ...(record.answers || {}) };
      let backfilledCount = 0;

      if (!record.score_table_md) continue;

      // 解析 score_table_md
      const lines = record.score_table_md.split('\n');
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('|')) continue;
        if (trimmed.includes('序号') || trimmed.match(/^\|[\s\-|:]+\|$/)) continue;

        const cells = trimmed.split('|').map((c: string) => c.trim()).filter((c: string) => c);
        if (cells.length >= 4) {
          const title = cells[2]; // 能力项
          const scoreStr = cells[3]; // 评分
          const score = parseInt(scoreStr, 10);
          if (title && !isNaN(score) && score >= 1 && score <= 5) {
            const qId = titleToId.get(title);
            if (qId) {
              if (!updatedAnswers[qId]) {
                updatedAnswers[qId] = { knowledgeExperience: '', rating: score };
                backfilledCount++;
              } else {
                const existing = updatedAnswers[qId] as Record<string, unknown>;
                if (existing.rating == null || (typeof existing.rating === 'number' && existing.rating === 0)) {
                  existing.rating = score;
                  backfilledCount++;
                }
              }
            }
          }
        }
      }

      if (backfilledCount > 0) {
        const { error: updateError } = await client
          .from('interview_records')
          .update({ answers: updatedAnswers, updated_at: new Date().toISOString() })
          .eq('id', record.id);

        if (updateError) {
          console.error(`[Backfill] 更新失败 ${record.employee_name}:`, updateError.message);
        } else {
          totalUpdated++;
          details.push({ id: record.id, name: record.employee_name, ratingsBackfilled: backfilledCount });
        }
      }
    }

    return NextResponse.json({
      success: true,
      message: `回填完成，更新了 ${totalUpdated} 条记录`,
      updated: totalUpdated,
      details,
    });
  } catch (error) {
    console.error('回填评分失败:', error);
    return NextResponse.json({ success: false, error: (error as Error).message }, { status: 500 });
  }
}
