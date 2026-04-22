import { NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';

/** GET /api/knowledge-stats — 知识库统计信息 */
export async function GET() {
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
      .select('linked_capabilities');
    if (e2) throw e2;

    const coveredCapabilities = new Set<string>();
    for (const doc of (docs || [])) {
      if (doc.linked_capabilities && Array.isArray(doc.linked_capabilities)) {
        for (const capId of doc.linked_capabilities) {
          coveredCapabilities.add(capId);
        }
      }
    }

    // 能力说明覆盖数
    const { count: describedCapabilities, error: e3 } = await client
      .from('capability_descriptions')
      .select('*', { count: 'exact', head: true });
    if (e3) throw e3;

    // 最近更新的5篇文档
    const { data: recentDocs, error: e4 } = await client
      .from('knowledge_docs')
      .select('id, title, doc_type, updated_at')
      .order('updated_at', { ascending: false })
      .limit(5);
    if (e4) throw e4;

    return NextResponse.json({
      success: true,
      data: {
        totalDocs: totalDocs || 0,
        totalCapabilities: 43,
        coveredCapabilities: coveredCapabilities.size,
        describedCapabilities: describedCapabilities || 0,
        recentDocs: recentDocs || [],
      },
    });
  } catch (error) {
    console.error('获取知识库统计失败:', error);
    return NextResponse.json({ success: false, error: (error as Error).message }, { status: 500 });
  }
}
