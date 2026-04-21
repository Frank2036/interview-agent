import { NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';

// 排除的能力维度（非技术能力评估项）
const EXCLUDED_CATEGORIES = ['工作背景与职责', '其他'];

const TECH_SERVICE_SUBS = [
  '基础设施', '技术能力-基础设施',
  '数据管理', '技术能力-数据管理',
  '人工智能', '技术能力-人工智能',
  '应用系统', '技术能力-应用系统',
  '行业方案', '技术能力-行业方案',
  '定制开发', '技术能力-定制开发',
  '信创方案', '技术能力-信创方案',
];

function getMajorCategory(category: string): string | null {
  if (category === '规划设计咨询') return '规划设计咨询';
  if (category === '运营运维服务') return '运营运维服务';
  if (TECH_SERVICE_SUBS.includes(category)) return '技术服务';
  if (category.startsWith('技术能力-')) return '技术服务';
  return null;
}

function getSubCategoryName(category: string): string {
  if (category.startsWith('技术能力-')) {
    return category.replace('技术能力-', '');
  }
  return category;
}

const MAJOR_ORDER: Record<string, number> = {
  '规划设计咨询': 1,
  '技术服务': 2,
  '运营运维服务': 3,
};

const TOTAL_EMPLOYEE_TARGET = 30; // 员工调研目标人数

// GET /api/dashboard
export async function GET() {
  try {
    const client = getSupabaseClient();

    const [questionsResult, recordsResult] = await Promise.all([
      client
        .from('interview_questions')
        .select('id, category, section, category_order, question_order, title, concept, has_rating')
        .order('category_order', { ascending: true })
        .order('question_order', { ascending: true }),
      client
        .from('interview_records')
        .select('id, employee_name, department, position, answers, score_table_md, status, interview_date, created_at')
        .eq('status', 'completed')
        .order('created_at', { ascending: false }),
    ]);

    if (questionsResult.error) throw new Error(`查询问题失败: ${questionsResult.error.message}`);
    if (recordsResult.error) throw new Error(`查询记录失败: ${recordsResult.error.message}`);

    const allQuestions = questionsResult.data || [];
    const records = recordsResult.data || [];
    const questions = allQuestions.filter(q => !EXCLUDED_CATEGORIES.includes(q.category));

    // === 计算各能力项评分 ===
    const questionScoreMap = new Map<string, { ratings: number[]; employees: { name: string; department: string; score: number }[] }>();
    for (const record of records) {
      if (!record.answers || typeof record.answers !== 'object') continue;
      const answers = record.answers as Record<string, { knowledgeExperience?: string; rating?: number | null }>;
      for (const [qId, ans] of Object.entries(answers)) {
        if (ans.rating != null && typeof ans.rating === 'number' && ans.rating >= 1 && ans.rating <= 5) {
          if (!questionScoreMap.has(qId)) questionScoreMap.set(qId, { ratings: [], employees: [] });
          const entry = questionScoreMap.get(qId)!;
          entry.ratings.push(ans.rating);
          entry.employees.push({ name: record.employee_name, department: record.department, score: ans.rating });
        }
      }
    }

    // === 构建三大类数据 ===
    const majorGroups = new Map<string, {
      name: string; order: number;
      subCategories: Map<string, { name: string; display: string; order: number; items: typeof questions }>;
    }>();

    for (const q of questions) {
      const majorCat = getMajorCategory(q.category);
      if (!majorCat) continue;
      if (!majorGroups.has(majorCat)) {
        majorGroups.set(majorCat, { name: majorCat, order: MAJOR_ORDER[majorCat] || 99, subCategories: new Map() });
      }
      const group = majorGroups.get(majorCat)!;
      const subKey = q.category;
      if (!group.subCategories.has(subKey)) {
        group.subCategories.set(subKey, { name: subKey, display: getSubCategoryName(q.category), order: q.category_order, items: [] });
      }
      group.subCategories.get(subKey)!.items.push(q);
    }

    const sortedMajors = Array.from(majorGroups.values()).sort((a, b) => a.order - b.order);

    // === 三个独立的旭日图数据 ===
    const sunburstCharts = sortedMajors.map(major => {
      const subCats = Array.from(major.subCategories.values()).sort((a, b) => a.order - b.order);
      const isSingleSub = subCats.length === 1 && subCats[0].name === major.name;

      let children;
      if (isSingleSub) {
        children = subCats[0].items.map(item => {
          const scoreData = questionScoreMap.get(item.id);
          const avg = scoreData && scoreData.ratings.length > 0
            ? Math.round((scoreData.ratings.reduce((s, v) => s + v, 0) / scoreData.ratings.length) * 10) / 10
            : 0;
          return { name: item.title, value: 1, questionId: item.id, avgScore: avg, ratingCount: scoreData?.ratings.length || 0 };
        });
      } else {
        children = subCats.map(sub => ({
          name: sub.display,
          children: sub.items.map(item => {
            const scoreData = questionScoreMap.get(item.id);
            const avg = scoreData && scoreData.ratings.length > 0
              ? Math.round((scoreData.ratings.reduce((s, v) => s + v, 0) / scoreData.ratings.length) * 10) / 10
              : 0;
            return { name: item.title, value: 1, questionId: item.id, avgScore: avg, ratingCount: scoreData?.ratings.length || 0 };
          }),
        }));
      }

      // 大类汇总
      const majorRatings: number[] = [];
      for (const sub of subCats) {
        for (const item of sub.items) {
          const sd = questionScoreMap.get(item.id);
          if (sd) majorRatings.push(...sd.ratings);
        }
      }

      return {
        name: major.name,
        order: major.order,
        avgScore: majorRatings.length > 0 ? Math.round((majorRatings.reduce((s, v) => s + v, 0) / majorRatings.length) * 10) / 10 : 0,
        ratingCount: majorRatings.length,
        itemCount: subCats.reduce((sum, s) => sum + s.items.length, 0),
        children,
      };
    });

    // === 分类列表（供详情面板等使用）===
    const categories = sortedMajors.flatMap(major =>
      Array.from(major.subCategories.values())
        .sort((a, b) => a.order - b.order)
        .map(sub => ({
          name: sub.display,
          order: sub.order,
          majorCategory: major.name,
          items: sub.items.map(q => ({
            id: q.id, title: q.title, concept: q.concept || '',
            hasRating: q.has_rating ?? true, questionOrder: q.question_order,
          })),
        }))
    );

    // === 概览指标 ===
    const totalInterviewed = records.length;
    const allRatings: number[] = [];
    questionScoreMap.forEach(v => allRatings.push(...v.ratings));
    const avgScore = allRatings.length > 0
      ? Math.round((allRatings.reduce((s, v) => s + v, 0) / allRatings.length) * 10) / 10 : 0;

    const gapItems: { questionId: string; title: string; category: string; avgScore: number; count: number }[] = [];
    let uncoveredCount = 0;
    for (const cat of categories) {
      for (const item of cat.items) {
        const scoreData = questionScoreMap.get(item.id);
        if (scoreData && scoreData.ratings.length > 0) {
          const itemAvg = Math.round((scoreData.ratings.reduce((s, v) => s + v, 0) / scoreData.ratings.length) * 10) / 10;
          if (itemAvg < 3) gapItems.push({ questionId: item.id, title: item.title, category: cat.name, avgScore: itemAvg, count: scoreData.ratings.length });
        } else {
          uncoveredCount++;
        }
      }
    }
    gapItems.sort((a, b) => a.avgScore - b.avgScore);

    // 完成率
    const employeeCompletionRate = totalInterviewed > 0 ? Math.round((totalInterviewed / TOTAL_EMPLOYEE_TARGET) * 100) : 0;

    // 最新动态
    const recentActivity = records.slice(0, 5).map(r => ({
      id: r.id, employeeName: r.employee_name, department: r.department,
      interviewDate: r.interview_date, createdAt: r.created_at,
    }));

    // 各问题评分详情
    const questionScores: Record<string, { avgScore: number; ratingCount: number; distribution: Record<number, number>; employees: { name: string; department: string; score: number }[] }> = {};
    for (const cat of categories) {
      for (const item of cat.items) {
        const scoreData = questionScoreMap.get(item.id);
        const distribution: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
        if (scoreData) {
          for (const r of scoreData.ratings) distribution[r] = (distribution[r] || 0) + 1;
          questionScores[item.id] = {
            avgScore: Math.round((scoreData.ratings.reduce((s, v) => s + v, 0) / scoreData.ratings.length) * 10) / 10,
            ratingCount: scoreData.ratings.length, distribution, employees: scoreData.employees,
          };
        } else {
          questionScores[item.id] = { avgScore: 0, ratingCount: 0, distribution, employees: [] };
        }
      }
    }

    return NextResponse.json({
      success: true,
      data: {
        overview: {
          totalCapabilities: questions.length,
          totalInterviewed,
          employeeCompletionRate,
          supplierCount: 0,
          supplierCompletionRate: null,
          expertCount: 0,
          expertCompletionRate: null,
          avgScore,
          gapCount: gapItems.length,
          uncoveredCount,
        },
        sunburstCharts,
        categories,
        gapTop5: gapItems.slice(0, 5),
        recentActivity,
        questionScores,
      },
    });
  } catch (error) {
    console.error('获取仪表盘数据失败:', error);
    return NextResponse.json({ success: false, error: (error as Error).message }, { status: 500 });
  }
}
