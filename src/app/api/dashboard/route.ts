import { NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';

// 排除的能力维度（非技术能力评估项）
const EXCLUDED_CATEGORIES = ['工作背景与职责', '其他'];

// 技术服务子类关键词（两种数据库命名风格）
const TECH_SERVICE_SUBS = [
  '基础设施', '技术能力-基础设施',
  '数据管理', '技术能力-数据管理',
  '人工智能', '技术能力-人工智能',
  '应用系统', '技术能力-应用系统',
  '行业方案', '技术能力-行业方案',
  '定制开发', '技术能力-定制开发',
  '信创方案', '技术能力-信创方案',
];

// 三大类映射
function getMajorCategory(category: string): string | null {
  if (category === '规划设计咨询') return '规划设计咨询';
  if (category === '运营运维服务') return '运营运维服务';
  if (TECH_SERVICE_SUBS.includes(category)) return '技术服务';
  if (category.startsWith('技术能力-')) return '技术服务'; // 兜底
  return null; // 排除的类别
}

// 子类显示名（去掉"技术能力-"前缀）
function getSubCategoryName(category: string): string {
  if (category.startsWith('技术能力-')) {
    return category.replace('技术能力-', '');
  }
  return category;
}

// GET /api/dashboard - 首页仪表盘数据
export async function GET() {
  try {
    const client = getSupabaseClient();

    // 并行查询所有需要的数据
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

    // 过滤掉非能力评估项
    const questions = allQuestions.filter(q => !EXCLUDED_CATEGORIES.includes(q.category));

    // === 1. 计算各能力项评分 ===
    const questionScoreMap = new Map<string, { ratings: number[]; employees: { name: string; department: string; score: number }[] }>();

    for (const record of records) {
      if (!record.answers || typeof record.answers !== 'object') continue;
      const answers = record.answers as Record<string, { knowledgeExperience?: string; rating?: number | null }>;
      for (const [qId, ans] of Object.entries(answers)) {
        if (ans.rating != null && typeof ans.rating === 'number' && ans.rating >= 1 && ans.rating <= 5) {
          if (!questionScoreMap.has(qId)) {
            questionScoreMap.set(qId, { ratings: [], employees: [] });
          }
          const entry = questionScoreMap.get(qId)!;
          entry.ratings.push(ans.rating);
          entry.employees.push({
            name: record.employee_name,
            department: record.department,
            score: ans.rating,
          });
        }
      }
    }

    // === 2. 构建分类树 ===
    // 按大类分组
    const majorGroups = new Map<string, {
      name: string;
      order: number;
      subCategories: Map<string, { name: string; display: string; order: number; items: typeof questions }>;
    }>();

    // 大类排序
    const majorOrderMap: Record<string, number> = {
      '规划设计咨询': 1,
      '技术服务': 2,
      '运营运维服务': 3,
    };

    for (const q of questions) {
      const majorCat = getMajorCategory(q.category);
      if (!majorCat) continue;

      if (!majorGroups.has(majorCat)) {
        majorGroups.set(majorCat, {
          name: majorCat,
          order: majorOrderMap[majorCat] || 99,
          subCategories: new Map(),
        });
      }

      const group = majorGroups.get(majorCat)!;
      const subKey = q.category;
      const subDisplay = getSubCategoryName(q.category);

      if (!group.subCategories.has(subKey)) {
        group.subCategories.set(subKey, {
          name: subKey,
          display: subDisplay,
          order: q.category_order,
          items: [],
        });
      }
      group.subCategories.get(subKey)!.items.push(q);
    }

    // 按大类顺序排列
    const sortedMajors = Array.from(majorGroups.values()).sort((a, b) => a.order - b.order);

    // === 3. 构建返回的分类数据 ===
    const categories = sortedMajors.flatMap(major =>
      Array.from(major.subCategories.values())
        .sort((a, b) => a.order - b.order)
        .map(sub => ({
          name: sub.display,
          order: sub.order,
          majorCategory: major.name,
          items: sub.items.map(q => ({
            id: q.id,
            title: q.title,
            concept: q.concept || '',
            hasRating: q.has_rating ?? true,
            questionOrder: q.question_order,
          })),
        }))
    );

    // === 4. 构建旭日图数据 ===
    const sunburstData = sortedMajors.map(major => {
      const subCats = Array.from(major.subCategories.values()).sort((a, b) => a.order - b.order);

      // 对于规划设计咨询和运营运维服务，子类=大类本身，只有一层
      // 需要将结构展平为：大类 → 能力项
      const isSingleSubCategory = subCats.length === 1 && subCats[0].name === major.name;

      if (isSingleSubCategory) {
        // 直接显示能力项作为第二层
        return {
          name: major.name,
          children: subCats[0].items.map(item => {
            const scoreData = questionScoreMap.get(item.id);
            const avg = scoreData && scoreData.ratings.length > 0
              ? Math.round((scoreData.ratings.reduce((s, v) => s + v, 0) / scoreData.ratings.length) * 10) / 10
              : 0;
            return {
              name: item.title,
              value: 1,
              questionId: item.id,
              avgScore: avg,
              ratingCount: scoreData?.ratings.length || 0,
            };
          }),
        };
      }

      // 技术服务：大类 → 子类 → 能力项（三层）
      return {
        name: major.name,
        children: subCats.map(sub => ({
          name: sub.display,
          children: sub.items.map(item => {
            const scoreData = questionScoreMap.get(item.id);
            const avg = scoreData && scoreData.ratings.length > 0
              ? Math.round((scoreData.ratings.reduce((s, v) => s + v, 0) / scoreData.ratings.length) * 10) / 10
              : 0;
            return {
              name: item.title,
              value: 1,
              questionId: item.id,
              avgScore: avg,
              ratingCount: scoreData?.ratings.length || 0,
            };
          }),
        })),
      };
    });

    // === 5. 概览指标 ===
    const totalInterviewed = records.length;
    const allRatings: number[] = [];
    questionScoreMap.forEach(v => allRatings.push(...v.ratings));
    const avgScore = allRatings.length > 0
      ? Math.round((allRatings.reduce((s, v) => s + v, 0) / allRatings.length) * 10) / 10
      : 0;

    // 缺口：平均分 < 3 的能力项
    const gapItems: { questionId: string; title: string; category: string; avgScore: number; count: number }[] = [];
    for (const cat of categories) {
      for (const item of cat.items) {
        const scoreData = questionScoreMap.get(item.id);
        if (scoreData && scoreData.ratings.length > 0) {
          const itemAvg = Math.round((scoreData.ratings.reduce((s, v) => s + v, 0) / scoreData.ratings.length) * 10) / 10;
          if (itemAvg < 3) {
            gapItems.push({
              questionId: item.id,
              title: item.title,
              category: cat.name,
              avgScore: itemAvg,
              count: scoreData.ratings.length,
            });
          }
        }
      }
    }
    gapItems.sort((a, b) => a.avgScore - b.avgScore);
    const gapCount = gapItems.length;

    // 未覆盖：没有任何人评分的能力项
    let uncoveredCount = 0;
    for (const cat of categories) {
      for (const item of cat.items) {
        if (!questionScoreMap.has(item.id)) uncoveredCount++;
      }
    }

    // === 6. 最新动态 ===
    const recentActivity = records.slice(0, 5).map(r => ({
      id: r.id,
      employeeName: r.employee_name,
      department: r.department,
      interviewDate: r.interview_date,
      createdAt: r.created_at,
    }));

    // === 7. 部门分布 ===
    const departmentMap = new Map<string, number>();
    for (const r of records) {
      departmentMap.set(r.department, (departmentMap.get(r.department) || 0) + 1);
    }
    const departmentDistribution = Array.from(departmentMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);

    // === 8. 各问题评分详情 ===
    const questionScores: Record<string, {
      avgScore: number;
      ratingCount: number;
      distribution: Record<number, number>;
      employees: { name: string; department: string; score: number }[];
    }> = {};

    for (const cat of categories) {
      for (const item of cat.items) {
        const scoreData = questionScoreMap.get(item.id);
        const distribution: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
        if (scoreData) {
          for (const r of scoreData.ratings) {
            distribution[r] = (distribution[r] || 0) + 1;
          }
          const avg = Math.round((scoreData.ratings.reduce((s, v) => s + v, 0) / scoreData.ratings.length) * 10) / 10;
          questionScores[item.id] = {
            avgScore: avg,
            ratingCount: scoreData.ratings.length,
            distribution,
            employees: scoreData.employees,
          };
        } else {
          questionScores[item.id] = {
            avgScore: 0,
            ratingCount: 0,
            distribution,
            employees: [],
          };
        }
      }
    }

    // === 9. 各大类和子类平均分 ===
    const categoryScores: { name: string; avgScore: number; ratingCount: number; type: 'major' | 'sub' }[] = [];

    for (const major of sortedMajors) {
      const majorRatings: number[] = [];
      for (const [_, sub] of major.subCategories) {
        const subRatings: number[] = [];
        for (const item of sub.items) {
          const scoreData = questionScoreMap.get(item.id);
          if (scoreData) subRatings.push(...scoreData.ratings);
        }
        if (subRatings.length > 0) {
          // 如果子类名和大类名相同，不重复添加
          if (sub.name !== major.name) {
            categoryScores.push({
              name: getSubCategoryName(sub.name),
              avgScore: Math.round((subRatings.reduce((s, v) => s + v, 0) / subRatings.length) * 10) / 10,
              ratingCount: subRatings.length,
              type: 'sub',
            });
          }
          majorRatings.push(...subRatings);
        }
      }
      if (majorRatings.length > 0) {
        categoryScores.push({
          name: major.name,
          avgScore: Math.round((majorRatings.reduce((s, v) => s + v, 0) / majorRatings.length) * 10) / 10,
          ratingCount: majorRatings.length,
          type: 'major',
        });
      }
    }

    return NextResponse.json({
      success: true,
      data: {
        overview: {
          totalInterviewed,
          avgScore,
          gapCount,
          uncoveredCount,
          totalCapabilities: questions.length,
        },
        categories,
        sunburstData,
        gapTop5: gapItems.slice(0, 5),
        recentActivity,
        departmentDistribution,
        questionScores,
        categoryScores,
      },
    });
  } catch (error) {
    console.error('获取仪表盘数据失败:', error);
    return NextResponse.json(
      { success: false, error: (error as Error).message },
      { status: 500 }
    );
  }
}
