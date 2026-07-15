import { NextRequest, NextResponse } from 'next/server';
import { requireAdminRole } from '@/lib/auth';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { auditLog } from '@/lib/audit';
import { clearCache, CACHE_KEYS } from '@/lib/cache';

export async function POST(request: NextRequest) {
  const adminCheck = await requireAdminRole(request);
  if (adminCheck instanceof Response) return adminCheck;

  try {
    const body = await request.json();

    // 输入校验（前端传 snake_case 字段名）
    const employeeName = body.employee_name || body.employeeName;
    if (!employeeName || typeof employeeName !== 'string' || employeeName.trim().length === 0) {
      return NextResponse.json({ success: false, error: '员工姓名不能为空' }, { status: 400 });
    }
    // 部门和岗位可以为空（自评估表可能未填）
    const department = (body.department && typeof body.department === 'string') ? body.department.trim() : '';
    const position = (body.position && typeof body.position === 'string') ? body.position.trim() : '';
    if (!body.answers || typeof body.answers !== 'object') {
      return NextResponse.json({ success: false, error: '评分数据不能为空' }, { status: 400 });
    }

    const client = getSupabaseClient();

    // 获取问题列表用于构建评分依据
    const { data: questions } = await client
      .from('interview_questions')
      .select('id, category, title')
      .order('category, title');

    // 构建 answers 映射：能力项名称 → questionId
    const nameToId: Record<string, string> = {};
    const allIds: Set<string> = new Set();
    for (const q of (questions || [])) {
      if (q.title) {
        nameToId[q.title] = q.id;
      }
      allIds.add(q.id);
    }

    // 将解析的评分转为按 questionId 的 answers
    // 前端可能传两种格式：
    //   1. {questionId: score} — UUID格式的key，直接使用
    //   2. {能力项名称: score} — 名称格式的key，需要通过nameToId转换
    const answers: Record<string, number> = {};
    const unmatchedNames: string[] = [];

    for (const [key, score] of Object.entries(body.answers)) {
      if (allIds.has(key)) {
        // key已经是questionId（UUID格式）
        answers[key] = Number(score);
      } else {
        // key是能力项名称，需要转换
        const qId = nameToId[key];
        if (qId) {
          answers[qId] = Number(score);
        } else {
          unmatchedNames.push(key);
        }
      }
    }

    // 生成打分表 Markdown
    const scoreTableRows: string[] = [];
    const scoreDescriptions: Record<number, string> = {
      0: '未评估',
      1: '了解',
      2: '参与',
      3: '应用',
      4: '专家',
      5: '资深',
    };

    // 按大类分组
    const categorized: Record<string, { sub: string; name: string; score: number }[]> = {};
    for (const q of (questions || [])) {
      if (answers[q.id] !== undefined) {
        const cats = (q.category || '').split('-');
        const mainCat = cats[0] || '其他';
        const subCat = cats.slice(1).join('-') || '';
        if (!categorized[mainCat]) categorized[mainCat] = [];
        categorized[mainCat].push({ sub: subCat, name: q.title || '', score: answers[q.id] });
      }
    }

    for (const [mainCat, items] of Object.entries(categorized)) {
      scoreTableRows.push(`**${mainCat}**`);
      scoreTableRows.push('| 能力项 | 评分 | 等级 | 评分依据 |');
      scoreTableRows.push('|--------|------|------|----------|');
      for (const item of items) {
        const desc = scoreDescriptions[item.score] || '未知';
        scoreTableRows.push(`| ${item.name} | ${item.score} | ${desc} | 自评估 |`);
      }
      scoreTableRows.push('');
    }

    const scoreTableMd = scoreTableRows.join('\n');
    const interviewDate = body.interview_date || body.interviewDate || new Date().toISOString().split('T')[0];

    // 创建访谈记录（interview_type列在生产环境存在，开发环境可能没有，忽略错误）
    const insertData: Record<string, unknown> = {
      employee_name: employeeName.trim(),
      department,
      position,
      interview_date: interviewDate,
      interviewer: typeof body.interviewer === 'string' ? body.interviewer.trim() || null : '自评估',
      status: 'completed',
      answers,
      score_table_md: scoreTableMd,
      summary_md: null,
      audio_zip_path: null,
    };

    let { data, error } = await client
      .from('interview_records')
      .insert({ ...insertData, interview_type: body.interview_type || 'employee' })
      .select()
      .single();

    // 开发环境可能没有interview_type列，去掉重试
    if (error && error.message?.includes('interview_type')) {
      const result = await client
        .from('interview_records')
        .insert(insertData)
        .select()
        .single();
      data = result.data;
      error = result.error;
    }

    if (error) throw new Error(`创建记录失败: ${error.message}`);

    auditLog({ action: 'create', resource: 'interview_records', resource_id: data?.id, username: adminCheck.username, role: adminCheck.role, detail: { source: 'manual' } });
    clearCache(CACHE_KEYS.DASHBOARD);

    return NextResponse.json({
      success: true,
      data,
      unmatchedNames: unmatchedNames.length > 0 ? unmatchedNames : undefined,
    });
  } catch (error) {
    console.error('手动创建访谈记录失败:', error);
    return NextResponse.json({ success: false, error: (error as Error).message }, { status: 500 });
  }
}
