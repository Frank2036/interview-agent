import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';

/**
 * POST /api/admin/migrate-categories
 *
 * 合并信创方案到定制开发（v1.6.0 → v1.7.0 结构变更）
 *
 * 变更内容：
 * 1. interview_questions: 删除软件评测+信创方案4题，新增信创改造题
 * 2. interview_records.answers: 删除旧题key，新增信创改造评分(max)和经验文字(合并)
 * 3. capability_descriptions: 删除旧5条，新增信创改造1条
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

    // ============ 1. 检测环境（生产环境 category 带"技术能力-"前缀） ============
    const { data: sampleQuestions } = await client
      .from('interview_questions')
      .select('category')
      .limit(5);

    const hasPrefix = (sampleQuestions || []).some((q: { category?: string }) => q.category?.startsWith('技术能力-'));
    const prefix = hasPrefix ? '技术能力-' : '';
    console.info(`[Migrate] 环境: ${hasPrefix ? '生产' : '开发'}, category前缀: "${prefix}"`);

    const categoryDingzhikaifa = `${prefix}定制开发`;

    // ============ 2. 旧题ID和新题定义 ============
    const OLD_QUESTION_IDS = {
      xinchuang_hardware: 'fdf0ac73-61f9-4e47-968b-4d742b908803', // 信创方案-基础硬件
      xinchuang_software: 'fb6843e8-1b31-433d-81b8-1392eb761124', // 信创方案-基础软件
      xinchuang_app:      'f894dea1-f8d1-478a-ada7-883ad241aecf', // 信创方案-应用软件
      xinchuang_security: '03054ed2-b8d8-4c85-837a-241db47909f3', // 信创方案-信息安全
      ruanjian_pingce:    'f6c9af1a-403c-403d-88d0-316e32c29dbc', // 定制开发-软件评测
    };
    const NEW_QUESTION_ID = 'e7a9c1d3-5f2e-4b8a-a6d4-3c1f9e7b2d80'; // 信创改造

    const allOldIds = Object.values(OLD_QUESTION_IDS);
    const xinchuangIds = [
      OLD_QUESTION_IDS.xinchuang_hardware,
      OLD_QUESTION_IDS.xinchuang_software,
      OLD_QUESTION_IDS.xinchuang_app,
      OLD_QUESTION_IDS.xinchuang_security,
    ];

    // ============ 3. 检查是否已执行过（幂等） ============
    const { data: existingNew } = await client
      .from('interview_questions')
      .select('id')
      .eq('id', NEW_QUESTION_ID);

    if (existingNew && existingNew.length > 0) {
      return NextResponse.json({
        success: true,
        message: '迁移已执行过，无需重复操作',
        skipped: true,
      });
    }

    const results: string[] = [];

    // ============ 4. 获取定制开发的 category_order ============
    const { data: dingzhiQuestions } = await client
      .from('interview_questions')
      .select('category_order')
      .eq('category', categoryDingzhikaifa)
      .limit(1);

    const categoryOrder = dingzhiQuestions?.[0]?.category_order ?? 7;

    // ============ 5. 新增"信创改造"题目 ============
    const { error: insertQuestionError } = await client
      .from('interview_questions')
      .insert({
        id: NEW_QUESTION_ID,
        category: categoryDingzhikaifa,
        section: categoryDingzhikaifa,
        category_order: categoryOrder,
        question_order: 3,
        title: '信创改造',
        question: '请介绍您在信创改造方面的工作经验，包括国产化硬件适配、基础软件迁移、应用系统改造、信息安全适配等方面。',
        concept: '信创改造能力，包括国产CPU/服务器/存储选型适配、国产操作系统/数据库/中间件迁移、应用软件国产化改造、国密及安全产品适配等。',
        example: '参与过某政府部门的信创迁移项目，负责将原有x86服务器迁移到鲲鹏平台，完成达梦数据库适配和麒麟操作系统兼容性测试，并推动国密算法在应用中的落地。',
        has_rating: true,
        has_priority: false,
        priority: null,
      });

    if (insertQuestionError) {
      throw new Error(`新增信创改造题目失败: ${insertQuestionError.message}`);
    }
    results.push('新增题目: 信创改造');

    // ============ 6. 迁移 interview_records.answers ============
    const { data: records, error: recordsError } = await client
      .from('interview_records')
      .select('id, employee_name, answers')
      .not('answers', 'is', null);

    if (recordsError) throw new Error(`查询记录失败: ${recordsError.message}`);

    let migratedRecords = 0;

    for (const record of (records || [])) {
      const answers = record.answers || {};
      let hasXinchuangData = false;
      let maxRating = 0;
      const expParts: string[] = [];

      // 从信创4题提取 max rating 和合并经验文字
      for (const qId of xinchuangIds) {
        const answer = answers[qId];
        if (answer && typeof answer === 'object') {
          const a = answer as Record<string, unknown>;
          if (a.rating != null && typeof a.rating === 'number' && a.rating > 0) {
            maxRating = Math.max(maxRating, a.rating);
            hasXinchuangData = true;
          }
          if (a.knowledgeExperience && typeof a.knowledgeExperience === 'string' && a.knowledgeExperience.trim()) {
            expParts.push(a.knowledgeExperience.trim());
            hasXinchuangData = true;
          }
        }
      }

      // 构建新 answers 对象
      const newAnswers: Record<string, unknown> = {};

      // 复制所有不在删除列表中的 key
      for (const [key, value] of Object.entries(answers)) {
        if (!allOldIds.includes(key)) {
          newAnswers[key] = value;
        }
      }

      // 如果有信创数据，新增信创改造的 answer
      if (hasXinchuangData) {
        newAnswers[NEW_QUESTION_ID] = {
          rating: maxRating > 0 ? maxRating : null,
          knowledgeExperience: expParts.length > 0 ? expParts.join('；') : '',
        };
      }

      // 更新记录
      const { error: updateError } = await client
        .from('interview_records')
        .update({ answers: newAnswers, updated_at: new Date().toISOString() })
        .eq('id', record.id);

      if (updateError) {
        console.error(`[Migrate] 更新 ${record.employee_name} 失败:`, updateError.message);
      } else {
        migratedRecords++;
      }
    }

    results.push(`迁移评分数据: ${migratedRecords} 条记录`);

    // ============ 7. 删除旧题目 ============
    const { error: deleteQuestionsError } = await client
      .from('interview_questions')
      .delete()
      .in('id', allOldIds);

    if (deleteQuestionsError) {
      console.error('[Migrate] 删除旧题目失败:', deleteQuestionsError.message);
      results.push(`删除旧题目失败: ${deleteQuestionsError.message}`);
    } else {
      results.push('删除旧题目: 软件评测 + 信创方案4题');
    }

    // ============ 8. 更新 capability_descriptions ============
    // 删除旧能力说明
    const { error: deleteDescError } = await client
      .from('capability_descriptions')
      .delete()
      .in('question_id', allOldIds);

    if (deleteDescError) {
      console.error('[Migrate] 删除旧能力说明失败:', deleteDescError.message);
      results.push(`删除旧能力说明失败: ${deleteDescError.message}`);
    } else {
      results.push('删除旧能力说明: 5条');
    }

    // 新增信创改造能力说明
    const { error: insertDescError } = await client
      .from('capability_descriptions')
      .insert({
        question_id: NEW_QUESTION_ID,
        description: '信创改造能力，包括国产化硬件选型适配、基础软件迁移、应用系统国产化改造、信息安全产品适配等。涵盖从基础设施到应用层的全栈信创迁移能力，以及国密算法和安全产品适配。',
        key_technologies: '鲲鹏, 飞腾, 麒麟, 统信, 达梦, 东方通, 国密, 中间件迁移, 数据库适配, 操作系统兼容',
        level_definitions: {
          '1': '了解信创基本概念和政策背景，对国产化替代有基础认知',
          '2': '参与过信创适配工作，熟悉部分国产软硬件产品',
          '3': '能独立完成信创迁移方案设计和实施，具备跨层级适配经验',
          '4': '能主导企业级信创改造项目，具备全栈迁移架构设计能力',
          '5': '能设计全栈信创架构体系，制定信创技术标准和规范',
        },
      });

    if (insertDescError) {
      console.error('[Migrate] 新增信创改造能力说明失败:', insertDescError.message);
      results.push(`新增能力说明失败: ${insertDescError.message}`);
    } else {
      results.push('新增能力说明: 信创改造');
    }

    // ============ 9. 更新定制开发的 question_order（确保信创改造排第3） ============
    // 系统集成=1, 软件开发=2 不变，信创改造=3

    console.info('[Migrate] 迁移完成:', results.join(', '));

    return NextResponse.json({
      success: true,
      message: `迁移完成: ${results.join('; ')}`,
      details: results,
      migratedRecords,
      totalQuestionsRemoved: 5,
      totalQuestionsAdded: 1,
    });

  } catch (error) {
    console.error('[Migrate] 迁移失败:', error);
    return NextResponse.json({ success: false, error: (error as Error).message }, { status: 500 });
  }
}
