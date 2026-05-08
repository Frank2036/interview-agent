import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';

/**
 * POST /api/admin/migrate-remove-circulation
 *
 * 删除"流通技术"能力项（v1.7.0 → v1.8.0 结构变更）
 *
 * 变更内容：
 * 1. interview_questions: 删除"流通技术"题目
 * 2. interview_records.answers: 删除流通技术对应的answer key
 * 3. capability_descriptions: 删除流通技术能力说明
 *
 * 幂等设计：已执行过不会重复执行
 */
export async function POST(request: NextRequest) {
  const authHeader = request.headers.get('authorization');
  const token = authHeader?.replace('Bearer ', '');
  if (!token) {
    return NextResponse.json({ success: false, error: '需要认证' }, { status: 401 });
  }

  try {
    const client = getSupabaseClient();

    // 流通技术题目ID（开发/生产环境一致）
    const CIRCULATION_QUESTION_ID = '603ac178-16b3-4a27-8a5e-44b34d17fdd3';

    // ============ 1. 幂等检查：题目是否已删除 ============
    const { data: existingQ } = await client
      .from('interview_questions')
      .select('id')
      .eq('id', CIRCULATION_QUESTION_ID)
      .maybeSingle();

    if (!existingQ) {
      return NextResponse.json({
        success: true,
        message: '流通技术题目已删除，跳过迁移',
        skipped: true,
      });
    }

    const results = {
      deletedQuestion: false,
      updatedRecords: 0,
      deletedCapability: false,
    };

    // ============ 2. 从 interview_records.answers 中删除流通技术 key ============
    const { data: records } = await client
      .from('interview_records')
      .select('id, answers');

    
    if (records && records.length > 0) {
      for (const record of records) {
        const answers = record.answers as Record<string, unknown> | null;
        if (!answers || !(CIRCULATION_QUESTION_ID in answers)) continue;

        // 删除流通技术 key
        const newAnswers = { ...answers };
        delete newAnswers[CIRCULATION_QUESTION_ID];

        await client
          .from('interview_records')
          .update({ answers: newAnswers })
          .eq('id', record.id);

        results.updatedRecords++;
      }
    }

    // ============ 3. 删除流通技术题目 ============
    const { error: deleteQError } = await client
      .from('interview_questions')
      .delete()
      .eq('id', CIRCULATION_QUESTION_ID);

    if (deleteQError) {
      console.error('[Migrate] 删除流通技术题目失败:', deleteQError.message);
    } else {
      results.deletedQuestion = true;
    }

    // ============ 4. 删除流通技术能力说明 ============
    const { error: deleteCapError } = await client
      .from('capability_descriptions')
      .delete()
      .eq('question_id', CIRCULATION_QUESTION_ID);

    if (deleteCapError) {
      console.error('[Migrate] 删除流通技术能力说明失败:', deleteCapError.message);
    } else {
      results.deletedCapability = true;
    }

    // ============ 5. 清除仪表盘缓存 ============
    try {
      await fetch(`${process.env.COZE_PROJECT_DOMAIN_DEFAULT || 'http://localhost:5000'}/api/dashboard`, {
        method: 'PURGE',
      });
    } catch {
      // 缓存清除失败不影响迁移
    }

    console.info('[Migrate] 流通技术删除完成:', results);

    return NextResponse.json({
      success: true,
      message: '流通技术已删除，请点击"批量更新打分表"重新生成打分表',
      data: results,
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error('[Migrate] 流通技术删除失败:', msg);
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}
