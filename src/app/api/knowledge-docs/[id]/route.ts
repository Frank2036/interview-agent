import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { getSignedUrl, deleteFile } from '@/lib/storage';
import { clearCache, CACHE_KEYS } from '@/lib/cache';
import { requireAdminRole, requireAuth } from '@/lib/auth';
import { accessibleLevels } from '@/lib/security';
import { auditLog, getClientIp } from '@/lib/audit';
import type { UserRole } from '@/lib/auth';

type RouteContext = { params: Promise<{ id: string }> };

/** GET /api/knowledge-docs/[id] — 获取知识文档详情 */
export async function GET(request: NextRequest, { params }: RouteContext) {
  const [auth, authErr] = await requireAuth(request);
  if (authErr) return authErr;
  try {
    const { id } = await params;
    const levels = accessibleLevels(auth.role);
    const client = getSupabaseClient();
    const { data, error } = await client.from('knowledge_docs').select('*').eq('id', id).in('security_level', levels).single();
    if (error) throw new Error(`查询失败: ${error.message}`);
    if (!data) return NextResponse.json({ success: false, error: '未找到该文档' }, { status: 404 });

    // 如果有原文件，生成签名下载URL
    let fileDownloadUrl: string | null = null;
    if (data.file_storage_path) {
      fileDownloadUrl = await getSignedUrl('knowledge-files', data.file_storage_path);
    }

    return NextResponse.json({ success: true, data: { ...data, file_download_url: fileDownloadUrl } });
  } catch (error) {
    console.error('获取知识文档详情失败:', error);
    return NextResponse.json({ success: false, error: (error as Error).message }, { status: 500 });
  }
}

/** PUT /api/knowledge-docs/[id] — 更新知识文档 */
export async function PUT(request: NextRequest, { params }: RouteContext) {
  const adminCheck = await requireAdminRole(request);
  if (adminCheck instanceof Response) return adminCheck;
  try {
    const { id } = await params;
    const client = getSupabaseClient();
    const body = await request.json();

    const updateData: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (body.title !== undefined) updateData.title = body.title.trim();
    if (body.content !== undefined) updateData.content = body.content;
    if (body.doc_type !== undefined) updateData.doc_type = body.doc_type;
    if (body.external_url !== undefined) updateData.external_url = body.external_url || null;
    if (body.platform !== undefined) updateData.platform = body.platform || null;
    if (body.file_storage_path !== undefined) updateData.file_storage_path = body.file_storage_path;
    if (body.file_original_name !== undefined) updateData.file_original_name = body.file_original_name;
    if (body.file_size !== undefined) updateData.file_size = body.file_size;
    if (body.file_mime_type !== undefined) updateData.file_mime_type = body.file_mime_type;
    if (body.linked_capabilities !== undefined) updateData.linked_capabilities = body.linked_capabilities;
    if (body.tags !== undefined) updateData.tags = body.tags;
    if (body.security_level !== undefined) updateData.security_level = body.security_level;
    if (body.knowledge_category !== undefined) {
      const validCategories = ['methodology', 'case', 'standard', 'reference'];
      updateData.knowledge_category = validCategories.includes(body.knowledge_category) ? body.knowledge_category : 'reference';
    }

    const { data, error } = await client.from('knowledge_docs').update(updateData).eq('id', id).select().single();
    if (error) throw new Error(`更新失败: ${error.message}`);

    auditLog({ action: 'update', resource: 'knowledge_docs', resource_id: id, username: adminCheck.username, role: adminCheck.role, ip: getClientIp(request) });
    clearCache(CACHE_KEYS.KNOWLEDGE_STATS);

    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error('更新知识文档失败:', error);
    return NextResponse.json({ success: false, error: (error as Error).message }, { status: 500 });
  }
}

/** DELETE /api/knowledge-docs/[id] — 删除知识文档 */
export async function DELETE(request: NextRequest, { params }: RouteContext) {
  const adminCheck = await requireAdminRole(request);
  if (adminCheck instanceof Response) return adminCheck;
  try {
    const { id } = await params;
    const client = getSupabaseClient();

    // 先获取文档信息（用于删除Storage中的文件）
    const { data: doc } = await client.from('knowledge_docs').select('file_storage_path').eq('id', id).single();

    // 删除数据库记录
    const { error } = await client.from('knowledge_docs').delete().eq('id', id);
    if (error) throw new Error(`删除失败: ${error.message}`);

    // 删除Storage中的原文件（静默失败）
    if (doc?.file_storage_path) {
      await deleteFile('knowledge-files', doc.file_storage_path).catch(() => {});
    }

    auditLog({ action: 'delete', resource: 'knowledge_docs', resource_id: id, username: adminCheck.username, role: adminCheck.role, ip: getClientIp(request) });
    clearCache(CACHE_KEYS.KNOWLEDGE_STATS);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('删除知识文档失败:', error);
    return NextResponse.json({ success: false, error: (error as Error).message }, { status: 500 });
  }
}
