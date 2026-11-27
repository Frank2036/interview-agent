import { NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { getCache, setCache, clearCache, CACHE_KEYS } from '@/lib/cache';
import { requireAuth } from '@/lib/auth';

// 自动备份触发器：距上次备份超过24小时则异步触发
let backupInProgress = false;
const BACKUP_INTERVAL_MS = 24 * 60 * 60 * 1000; // 24h
async function triggerAutoBackup() {
  if (backupInProgress) return;
  const lastBackupStr = process.env.LAST_AUTO_BACKUP_TIME || '0';
  const lastBackup = parseInt(lastBackupStr, 10);
  if (Date.now() - lastBackup < BACKUP_INTERVAL_MS) return;
  backupInProgress = true;
  try {
    const backupUrl = `http://localhost:${process.env.DEPLOY_RUN_PORT || '5000'}/api/admin/auto-backup`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 120000); // 2min timeout
    await fetch(backupUrl, { method: 'POST', signal: controller.signal });
    clearTimeout(timeout);
    process.env.LAST_AUTO_BACKUP_TIME = String(Date.now());
  } catch {
    // 备份失败不影响主流程，下次访问时重试
  } finally {
    backupInProgress = false;
  }
}

// 排除的能力维度（非技术能力评估项）
const EXCLUDED_CATEGORIES = ['工作背景与职责', '其他'];

const TECH_SERVICE_SUBS = [
  '基础设施', '技术能力-基础设施',
  '数据管理', '技术能力-数据管理',
  '人工智能', '技术能力-人工智能',
  '应用系统', '技术能力-应用系统',
  '行业方案', '技术能力-行业方案',
  '定制开发', '技术能力-定制开发',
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

/**
 * 解析 score_table_md，提取能力项名称到评分的映射
 * 格式: | 序号 | 能力维度 | 能力项 | 评分 | 等级 | 评分依据 |
 * 仅返回 1-5 分的条目（0 分表示"未涉及"，不计入评分）
 */
function parseScoreTableMd(md: string): Map<string, number> {
  const result = new Map<string, number>();
  if (!md) return result;

  const lines = md.split('\n');
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('|')) continue;
    // 跳过表头和分隔行
    if (trimmed.includes('序号') || trimmed.match(/^\|[\s\-|:]+\|$/)) continue;

    const cells = trimmed.split('|').map(c => c.trim()).filter(c => c);
    if (cells.length >= 4) {
      const title = cells[2]; // 能力项
      const scoreStr = cells[3]; // 评分
      const score = parseInt(scoreStr, 10);
      if (title && !isNaN(score) && score >= 1 && score <= 5) {
        result.set(title, score);
      }
    }
  }
  return result;
}

// GET /api/dashboard
export async function GET(request: Request) {
  const [auth, authErr] = await requireAuth(request);
  if (authErr) return authErr;

  // 非 admin 角色（viewer/manager）仅展示 3 分及以上员工数据
  const isAdmin = auth.role === 'admin';

  // 异步触发自动备份检查（不阻塞响应）
  triggerAutoBackup().catch(() => {});

  // lite 模式：省略 employees/experts/vendors 数组，首屏轻量
  const url = new URL(request.url);
  const isLite = url.searchParams.get('lite') === '1';

  // 缓存按模式 + 角色组区分
  const roleGroup = isAdmin ? 'admin' : 'restricted';
  const cacheKey = isLite ? `${CACHE_KEYS.DASHBOARD}:lite:${roleGroup}` : `${CACHE_KEYS.DASHBOARD}:${roleGroup}`;
  const cached = getCache(cacheKey);
  if (cached) {
    return NextResponse.json(cached);
  }

  try {
    const client = getSupabaseClient();

    const [questionsResult, recordsResult, expertsResult, vendorsResult] = await Promise.all([
      client
        .from('interview_questions')
        .select('id, category, section, category_order, question_order, title, concept, has_rating, capability_type')
        .order('category_order', { ascending: true })
        .order('question_order', { ascending: true }),
      client
        .from('interview_records')
        .select('id, employee_name, department, position, answers, score_table_md, status, interview_date, created_at, active')
        .eq('status', 'completed')
        .order('created_at', { ascending: false }),
      client
        .from('experts')
        .select('id, name, organization, ratings'),
      client
        .from('vendors')
        .select('id, company_name, ratings'),
    ]);

    if (questionsResult.error) throw new Error(`查询问题失败: ${questionsResult.error.message}`);
    if (recordsResult.error) throw new Error(`查询记录失败: ${recordsResult.error.message}`);
    if (expertsResult.error) throw new Error(`查询专家失败: ${expertsResult.error.message}`);
    if (vendorsResult.error) throw new Error(`查询供应商失败: ${vendorsResult.error.message}`);

    const allQuestions = questionsResult.data || [];
    const records = (recordsResult.data || []).filter((r: { active?: boolean }) => r.active !== false);
    const experts = expertsResult.data || [];
    const vendors = vendorsResult.data || [];
    const questions = allQuestions.filter((q: { category: string }) => !EXCLUDED_CATEGORIES.includes(q.category));

    // 构建 title → questionId 映射（用于 score_table_md 回退）
    const titleToId = new Map<string, string>();
    for (const q of allQuestions) {
      titleToId.set(q.title, q.id);
    }

    // === 计算各能力项评分 ===
    const questionScoreMap = new Map<string, { ratings: number[]; employees: { name: string; department: string; score: number }[] }>();
    for (const record of records) {
      // 已从 answers 获取到有效评分的 questionId 集合
      const ratedQuestionIds = new Set<string>();

      // 1) 优先从 answers.rating 读取评分
      if (record.answers && typeof record.answers === 'object') {
        const answers = record.answers as Record<string, { knowledgeExperience?: string; rating?: number | null }>;
        for (const [qId, ans] of Object.entries(answers)) {
          if (ans.rating != null && typeof ans.rating === 'number' && ans.rating >= 1 && ans.rating <= 5) {
            if (!questionScoreMap.has(qId)) questionScoreMap.set(qId, { ratings: [], employees: [] });
            const entry = questionScoreMap.get(qId)!;
            entry.ratings.push(ans.rating);
            entry.employees.push({ name: record.employee_name, department: record.department, score: ans.rating });
            ratedQuestionIds.add(qId);
          }
        }
      }

      // 2) 回退：从 score_table_md 解析评分，补充 answers 中缺少的评分
      if (record.score_table_md) {
        const mdScores = parseScoreTableMd(record.score_table_md);
        for (const [title, score] of mdScores) {
          const qId = titleToId.get(title);
          if (qId && !ratedQuestionIds.has(qId)) {
            if (!questionScoreMap.has(qId)) questionScoreMap.set(qId, { ratings: [], employees: [] });
            const entry = questionScoreMap.get(qId)!;
            entry.ratings.push(score);
            entry.employees.push({ name: record.employee_name, department: record.department, score });
          }
        }
      }
    }

    // === 计算各能力项专家评分 ===
    const expertScoreMap = new Map<string, { ratings: number[]; experts: { name: string; organization: string | null; score: number }[] }>();
    for (const expert of experts) {
      if (!expert.ratings || typeof expert.ratings !== 'object') continue;
      for (const [qId, score] of Object.entries(expert.ratings)) {
        if (typeof score === 'number' && score >= 1 && score <= 5) {
          if (!expertScoreMap.has(qId)) expertScoreMap.set(qId, { ratings: [], experts: [] });
          const entry = expertScoreMap.get(qId)!;
          entry.ratings.push(score);
          entry.experts.push({ name: expert.name, organization: expert.organization, score });
        }
      }
    }

    // === 计算各能力项供应商评分 ===
    const vendorScoreMap = new Map<string, { ratings: number[]; vendors: { company_name: string; score: number }[] }>();
    for (const vendor of vendors) {
      if (!vendor.ratings || typeof vendor.ratings !== 'object') continue;
      for (const [qId, score] of Object.entries(vendor.ratings)) {
        if (typeof score === 'number' && score >= 1 && score <= 5) {
          if (!vendorScoreMap.has(qId)) vendorScoreMap.set(qId, { ratings: [], vendors: [] });
          const entry = vendorScoreMap.get(qId)!;
          entry.ratings.push(score);
          entry.vendors.push({ company_name: vendor.company_name, score });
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

    // 辅助：获取能力项最高分（公司能力 = 得分最高员工的得分）
    function getMaxScore(scoreData: { ratings: number[]; employees: { name: string; department: string; score: number }[] } | undefined): number {
      if (!scoreData || scoreData.ratings.length === 0) return 0;
      return Math.max(...scoreData.ratings);
    }
    // 辅助：获取专家最高分
    function getExpertMaxScore(qId: string): number {
      const sd = expertScoreMap.get(qId);
      return sd && sd.ratings.length > 0 ? Math.max(...sd.ratings) : 0;
    }
    // 辅助：获取供应商最高分
    function getVendorMaxScore(qId: string): number {
      const sd = vendorScoreMap.get(qId);
      return sd && sd.ratings.length > 0 ? Math.max(...sd.ratings) : 0;
    }

    // === 三个独立的旭日图数据 ===
    const sunburstCharts = sortedMajors.map(major => {
      const subCats = Array.from(major.subCategories.values()).sort((a, b) => a.order - b.order);
      const isSingleSub = subCats.length === 1 && subCats[0].name === major.name;

      let children;
      if (isSingleSub) {
        children = subCats[0].items.map((item: { id: string; title: string }) => {
          const scoreData = questionScoreMap.get(item.id);
          const maxScore = getMaxScore(scoreData);
          return { name: item.title, value: 1, questionId: item.id, companyScore: maxScore, expertScore: getExpertMaxScore(item.id), vendorScore: getVendorMaxScore(item.id), ratingCount: scoreData?.ratings.length || 0, expertRatingCount: expertScoreMap.get(item.id)?.ratings.length || 0, vendorRatingCount: vendorScoreMap.get(item.id)?.ratings.length || 0 };
        });
      } else {
        children = subCats.map(sub => ({
          name: sub.display,
          children: sub.items.map((item: { id: string; title: string }) => {
            const scoreData = questionScoreMap.get(item.id);
            const maxScore = getMaxScore(scoreData);
            return { name: item.title, value: 1, questionId: item.id, companyScore: maxScore, expertScore: getExpertMaxScore(item.id), vendorScore: getVendorMaxScore(item.id), ratingCount: scoreData?.ratings.length || 0, expertRatingCount: expertScoreMap.get(item.id)?.ratings.length || 0, vendorRatingCount: vendorScoreMap.get(item.id)?.ratings.length || 0 };
          }),
        }));
      }

      // 大类汇总：各能力项最高分的平均值
      const majorMaxScores: number[] = [];
      for (const sub of subCats) {
        for (const item of sub.items) {
          const maxScore = getMaxScore(questionScoreMap.get(item.id));
          if (maxScore > 0) majorMaxScores.push(maxScore);
        }
      }

      return {
        name: major.name,
        order: major.order,
        companyScore: majorMaxScores.length > 0 ? Math.round((majorMaxScores.reduce((s, v) => s + v, 0) / majorMaxScores.length) * 10) / 10 : 0,
        ratingCount: majorMaxScores.length,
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
          items: sub.items.map((q: { id: string; title: string; concept?: string; has_rating?: boolean; question_order: number; capability_type?: string }) => ({
            id: q.id, title: q.title, concept: q.concept || '',
            hasRating: q.has_rating ?? true, questionOrder: q.question_order,
            capability_type: q.capability_type,
          })),
        }))
    );

    // === 概览指标 ===
    const totalInterviewed = records.length;
    // 公司整体均分：各能力项最高分的平均
    const allMaxScores: number[] = [];
    for (const cat of categories) {
      for (const item of cat.items) {
        const maxScore = getMaxScore(questionScoreMap.get(item.id));
        if (maxScore > 0) allMaxScores.push(maxScore);
      }
    }
    const companyScore = allMaxScores.length > 0
      ? Math.round((allMaxScores.reduce((s, v) => s + v, 0) / allMaxScores.length) * 10) / 10 : 0;

    const gapItems: { questionId: string; title: string; category: string; companyScore: number; count: number }[] = [];
    let uncoveredCount = 0;
    for (const cat of categories) {
      for (const item of cat.items) {
        const scoreData = questionScoreMap.get(item.id);
        if (scoreData && scoreData.ratings.length > 0) {
          const itemMax = getMaxScore(scoreData);
          if (itemMax < 3) gapItems.push({ questionId: item.id, title: item.title, category: cat.name, companyScore: itemMax, count: scoreData.ratings.length });
        } else {
          uncoveredCount++;
        }
      }
    }
    gapItems.sort((a, b) => a.companyScore - b.companyScore);

    // 最新动态
    const recentActivity = records.slice(0, 5).map((r: { id: string; employee_name: string; department: string; interview_date: string; created_at: string }) => ({
      id: r.id, employeeName: r.employee_name, department: r.department,
      interviewDate: r.interview_date, createdAt: r.created_at,
    }));

    // 各问题评分详情（保留所有员工评分，供能力分析页使用）
    const questionScores: Record<string, { companyScore: number; expertScore: number; vendorScore: number; ratingCount: number; expertRatingCount: number; vendorRatingCount: number; distribution: Record<number, number>; employees: { name: string; department: string; score: number }[]; experts: { name: string; organization: string | null; score: number }[]; vendors: { company_name: string; score: number }[] }> = {};
    for (const cat of categories) {
      for (const item of cat.items) {
        const scoreData = questionScoreMap.get(item.id);
        const expertData = expertScoreMap.get(item.id);
        const vendorData = vendorScoreMap.get(item.id);
        const distribution: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
        if (scoreData) {
          for (const r of scoreData.ratings) distribution[r] = (distribution[r] || 0) + 1;
          // 非 admin 角色：过滤低分员工和分布
          const filteredEmployees = isAdmin ? scoreData.employees : scoreData.employees.filter(e => e.score >= 3);
          const filteredDistribution = isAdmin ? distribution : { 1: 0, 2: 0, 3: distribution[3] || 0, 4: distribution[4] || 0, 5: distribution[5] || 0 };
          questionScores[item.id] = {
            companyScore: getMaxScore(scoreData),
            expertScore: getExpertMaxScore(item.id),
            vendorScore: getVendorMaxScore(item.id),
            ratingCount: scoreData.ratings.length,
            expertRatingCount: expertData?.ratings.length || 0,
            vendorRatingCount: vendorData?.ratings.length || 0,
            distribution: filteredDistribution,
            employees: isLite ? [] : filteredEmployees,
            experts: isLite ? [] : (expertData?.experts || []),
            vendors: isLite ? [] : (vendorData?.vendors || []),
          };
        } else {
          questionScores[item.id] = {
            companyScore: 0,
            expertScore: getExpertMaxScore(item.id),
            vendorScore: getVendorMaxScore(item.id),
            ratingCount: 0,
            expertRatingCount: expertData?.ratings.length || 0,
            vendorRatingCount: vendorData?.ratings.length || 0,
            distribution,
            employees: [],
            experts: isLite ? [] : (expertData?.experts || []),
            vendors: isLite ? [] : (vendorData?.vendors || []),
          };
        }
      }
    }

    const responseData = {
      success: true,
      data: {
        overview: {
          totalCapabilities: questions.length,
          totalInterviewed,
          supplierCount: vendors.length,
          supplierCompletionRate: null,
          expertCount: experts.length,
          expertCompletionRate: null,
          companyScore,
          gapCount: gapItems.length,
          uncoveredCount,
        },
        sunburstCharts,
        categories,
        gapTop5: gapItems.slice(0, 5),
        recentActivity,
        questionScores,
      },
    };

    // 写入缓存（10分钟）
    setCache(cacheKey, responseData, 10 * 60 * 1000);

    return NextResponse.json(responseData);
  } catch (error) {
    console.error('获取仪表盘数据失败:', error);
    return NextResponse.json({ success: false, error: (error as Error).message }, { status: 500 });
  }
}

// DELETE /api/dashboard — 清除仪表盘缓存
// 注意：Next.js App Router 的 Route Handler 不支持 PURGE 方法（请求会被框架直接以
// 400 拒绝），此前导出 PURGE 导致该端点从未生效。此处改用受支持的 DELETE。
export async function DELETE() {
  clearCache(CACHE_KEYS.DASHBOARD);
  clearCache(`${CACHE_KEYS.DASHBOARD}:lite`);
  clearCache(CACHE_KEYS.KNOWLEDGE_STATS);
  return NextResponse.json({ success: true, message: '缓存已清除' });
}
