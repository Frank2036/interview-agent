import { NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { getCache, setCache, CACHE_KEYS } from '@/lib/cache';
import { requireAuth } from '@/lib/auth';

/** GET /api/knowledge-stats — 知识库统计信息 */
export async function GET(request: Request) {
  const [auth, authErr] = await requireAuth(request);
  if (authErr) return authErr;
  void auth;
  // 尝试读取缓存
  const cached = getCache(CACHE_KEYS.KNOWLEDGE_STATS);
  if (cached) {
    return NextResponse.json(cached);
  }

  try {
    const client = getSupabaseClient();

    // 文档总数
    const { count: totalDocs, error: e1 } = await client
      .from('knowledge_docs')
      .select('*', { count: 'exact', head: true });
    if (e1) throw e1;

    // 有知识文档覆盖的能力项数
    const { data: docs, error: e2 } = await client
      .from('knowledge_docs')
      .select('linked_capabilities, knowledge_category');
    if (e2) throw e2;

    const coveredCapabilities = new Set<string>();
    // 按知识分类统计
    const categoryCounts: Record<string, number> = { methodology: 0, case: 0, standard: 0, reference: 0 };
    // 每个能力项的文档计数
    const capabilityDocCounts: Record<string, number> = {};
    // 按知识分类分组获取最近文档
    const categoryRecentDocs: Record<string, Array<{ id: string; title: string; doc_type: string; knowledge_category: string; updated_at: string }>> = {
      methodology: [], case: [], standard: [], reference: [],
    };

    for (const doc of (docs || [])) {
      if (doc.linked_capabilities && Array.isArray(doc.linked_capabilities)) {
        for (const capId of doc.linked_capabilities) {
          coveredCapabilities.add(capId);
          capabilityDocCounts[capId] = (capabilityDocCounts[capId] || 0) + 1;
        }
      }
      const cat = doc.knowledge_category || 'reference';
      if (cat in categoryCounts) {
        categoryCounts[cat]++;
      }
    }

    // 能力说明覆盖数
    const { count: describedCapabilities, error: e3 } = await client
      .from('capability_descriptions')
      .select('*', { count: 'exact', head: true });
    if (e3) throw e3;

    // 能力项总数（从问题表动态统计，排除非能力评估类目）
    const { count: totalCapabilities, error: e4 } = await client
      .from('interview_questions')
      .select('*', { count: 'exact', head: true })
      .not('category', 'in', '("工作背景与职责","其他")');
    if (e4) throw e4;

    // 获取全部文档（按更新时间倒序），用于按分类分组
    const { data: allDocs, error: e5 } = await client
      .from('knowledge_docs')
      .select('id, title, doc_type, knowledge_category, updated_at')
      .order('updated_at', { ascending: false });
    if (e5) throw e5;

    for (const doc of (allDocs || [])) {
      const cat = doc.knowledge_category || 'reference';
      if (cat in categoryRecentDocs && categoryRecentDocs[cat].length < 20) {
        categoryRecentDocs[cat].push(doc);
      }
    }

    const responseData = {
      success: true,
      data: {
        totalDocs: totalDocs || 0,
        totalCapabilities: totalCapabilities || 0,
        coveredCapabilities: coveredCapabilities.size,
        describedCapabilities: describedCapabilities || 0,
        categoryCounts,
        capabilityDocCounts,
        categoryRecentDocs,
      },
    };

    // 写入缓存（5分钟）
    setCache(CACHE_KEYS.KNOWLEDGE_STATS, responseData);

    return NextResponse.json(responseData);
  } catch (error) {
    console.error('获取知识库统计失败:', error);
    return NextResponse.json({ success: false, error: (error as Error).message }, { status: 500 });
  }
}
