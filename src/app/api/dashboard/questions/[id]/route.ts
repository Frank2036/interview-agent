import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { getCache, setCache } from '@/lib/cache';
import { requireAuth } from '@/lib/auth';

// 能力详情API：返回单个问题的完整评分详情（含员工/专家/供应商列表）
// 缓存时长：10 分钟
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const [, authErr] = await requireAuth(request);
  if (authErr) return authErr;

  try {
    const { id: questionId } = await params;
    if (!questionId) {
      return NextResponse.json({ success: false, error: '能力ID不能为空' }, { status: 400 });
    }

    const cacheKey = `dashboard:question:${questionId}`;
    const cached = getCache<unknown>(cacheKey);
    if (cached) {
      return NextResponse.json({ success: true, data: cached });
    }

    const client = getSupabaseClient();

    // 1. 拉取员工评分（在职员工）
    const { data: employeeRecords, error: e1 } = await client
      .from('interview_records')
      .select('employee_name, department, answers')
      .or('active.is.null,active.eq.true');
    if (e1) {
      console.error('question detail emp query failed:', e1);
      return NextResponse.json({ success: false, error: e1.message }, { status: 500 });
    }

    const ratings: number[] = [];
    const employees: { name: string; department: string; score: number }[] = [];
    for (const r of employeeRecords || []) {
      const ans = r.answers?.[questionId];
      // 兼容两种结构：直接数字 或 { rating: number }
      const score = typeof ans === 'number' ? ans : (ans && typeof ans === 'object' && typeof ans.rating === 'number' ? ans.rating : null);
      if (score != null && score >= 1 && score <= 5) {
        ratings.push(score);
        employees.push({
          name: r.employee_name,
          department: r.department || '',
          score,
        });
      }
    }

    // 2. 专家评分（experts 表的 ratings 字段）
    const { data: expertRows, error: e2 } = await client
      .from('experts')
      .select('name, organization, ratings');
    let expertScore = 0;
    let expertRatingCount = 0;
    const experts: { name: string; organization: string | null; score: number }[] = [];
    if (!e2 && expertRows) {
      for (const r of expertRows) {
        const score = r.ratings?.[questionId];
        if (typeof score === 'number' && score >= 1 && score <= 5) {
          if (score > expertScore) expertScore = score;
          expertRatingCount++;
          experts.push({
            name: r.name,
            organization: r.organization,
            score,
          });
        }
      }
    }

    // 3. 供应商评分（vendors 表的 ratings 字段）
    const { data: vendorRows, error: e3 } = await client
      .from('vendors')
      .select('company_name, ratings');
    let vendorScore = 0;
    let vendorRatingCount = 0;
    const vendors: { company_name: string; score: number }[] = [];
    if (!e3 && vendorRows) {
      for (const r of vendorRows) {
        const score = r.ratings?.[questionId];
        if (typeof score === 'number' && score >= 1 && score <= 5) {
          if (score > vendorScore) vendorScore = score;
          vendorRatingCount++;
          vendors.push({
            company_name: r.company_name,
            score,
          });
        }
      }
    }

    const distribution: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    for (const r of ratings) distribution[r] = (distribution[r] || 0) + 1;
    const companyScore = ratings.length > 0 ? Math.max(...ratings) : 0;

    const result = {
      companyScore,
      expertScore,
      vendorScore,
      ratingCount: ratings.length,
      expertRatingCount,
      vendorRatingCount,
      distribution,
      employees,
      experts,
      vendors,
    };

    // 缓存 10 分钟
    setCache(cacheKey, result, 10 * 60 * 1000);

    return NextResponse.json({ success: true, data: result });
  } catch (err) {
    console.error('question detail API error:', err);
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : '未知错误' },
      { status: 500 }
    );
  }
}