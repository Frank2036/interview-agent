import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { clearCache, CACHE_KEYS } from '@/lib/cache';
import { requireAdminRole, requireAuth } from '@/lib/auth';
import { accessibleLevels } from '@/lib/security';
import { auditLog, getClientIp } from '@/lib/audit';
import type { UserRole } from '@/lib/auth';

/** GET /api/knowledge-docs — 获取知识文档列表 */
export async function GET(request: NextRequest) {
  const [auth, authErr] = await requireAuth(request);
  if (authErr) return authErr;
  try {
    const client = getSupabaseClient();
    const searchParams = request.nextUrl.searchParams;
    const keyword = searchParams.get('keyword');
    const docType = searchParams.get('doc_type');
    const capabilityId = searchParams.get('capability_id');
    const knowledgeCategory = searchParams.get('knowledge_category');

    // 根据角色过滤密级
    const levels = accessibleLevels(auth.role);

    let query = client
      .from('knowledge_docs')
      .select('*')
      .in('security_level', levels)
      .order('updated_at', { ascending: false });

    if (keyword && keyword.length <= 200) {
      query = query.or(`title.ilike.%${keyword}%,content.ilike.%${keyword}%`);
    }
    if (docType) {
      query = query.eq('doc_type', docType);
    }
    if (capabilityId) {
      query = query.contains('linked_capabilities', [capabilityId]);
    }
    if (knowledgeCategory) {
      query = query.eq('knowledge_category', knowledgeCategory);
    }

    const { data, error } = await query;
    if (error) throw new Error(`查询失败: ${error.message}`);

    return NextResponse.json({ success: true, data: data || [] });
  } catch (error) {
    console.error('获取知识文档失败:', error);
    return NextResponse.json({ success: false, error: (error as Error).message }, { status: 500 });
  }
}

/** POST /api/knowledge-docs — 创建知识文档 */
export async function POST(request: NextRequest) {
  const adminCheck = await requireAdminRole(request);
  if (adminCheck instanceof Response) return adminCheck;
  try {
    const client = getSupabaseClient();
    const body = await request.json();

    if (!body.title || typeof body.title !== 'string' || body.title.trim().length === 0) {
      return NextResponse.json({ success: false, error: '标题为必填项' }, { status: 400 });
    }

    const validDocTypes = ['wiki', 'extracted', 'link', 'file'];
    const docType = validDocTypes.includes(body.doc_type) ? body.doc_type : 'wiki';

    const validCategories = ['methodology', 'case', 'standard', 'reference'];
    const knowledgeCategory = validCategories.includes(body.knowledge_category) ? body.knowledge_category : 'reference';

    const insertData: Record<string, unknown> = {
      title: body.title.trim(),
      doc_type: docType,
      knowledge_category: knowledgeCategory,
      content: body.content || '',
      external_url: body.external_url || null,
      platform: body.platform || null,
      file_storage_path: body.file_storage_path || null,
      file_original_name: body.file_original_name || null,
      file_size: body.file_size || null,
      file_mime_type: body.file_mime_type || null,
      linked_capabilities: body.linked_capabilities || [],
      tags: body.tags || [],
      security_level: body.security_level || 'internal',
      created_by: body.created_by || null,
    };

    const { data, error } = await client.from('knowledge_docs').insert(insertData).select().single();
    if (error) throw new Error(`创建失败: ${error.message}`);

    auditLog({ action: 'create', resource: 'knowledge_docs', resource_id: data?.id, username: adminCheck.username, role: adminCheck.role, ip: getClientIp(request) });
    clearCache(CACHE_KEYS.KNOWLEDGE_STATS);

    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error('创建知识文档失败:', error);
    return NextResponse.json({ success: false, error: (error as Error).message }, { status: 500 });
  }
}
