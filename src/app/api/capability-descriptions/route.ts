import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { clearCache, CACHE_KEYS } from '@/lib/cache';
import { requireAdminRole, verifyRequestRole } from '@/lib/auth';
import { auditLog, getClientIp } from '@/lib/audit';

/** GET /api/capability-descriptions — 获取能力说明列表 */
export async function GET(request: NextRequest) {
  try {
    const client = getSupabaseClient();
    const searchParams = request.nextUrl.searchParams;
    const questionId = searchParams.get('question_id');

    let query = client
      .from('capability_descriptions')
      .select('*, interview_questions(id, title, category, question_order)')
      .order('created_at', { ascending: false });

    if (questionId) {
      query = query.eq('question_id', questionId);
    }

    const { data, error } = await query;
    if (error) throw new Error(`查询失败: ${error.message}`);

    return NextResponse.json({ success: true, data: data || [] });
  } catch (error) {
    console.error('获取能力说明失败:', error);
    return NextResponse.json({ success: false, error: (error as Error).message }, { status: 500 });
  }
}

/** POST /api/capability-descriptions — 创建/更新能力说明（upsert by question_id） */
export async function POST(request: NextRequest) {
  const adminCheck = await requireAdminRole(request);
  if (adminCheck instanceof Response) return adminCheck;
  try {
    const client = getSupabaseClient();
    const body = await request.json();

    if (!body.question_id) {
      return NextResponse.json({ success: false, error: 'question_id为必填项' }, { status: 400 });
    }

    const upsertData: Record<string, unknown> = {
      question_id: body.question_id,
      description: body.description || '',
      level_definitions: body.level_definitions || {},
      typical_cases: body.typical_cases || '',
      key_technologies: body.key_technologies || '',
      security_level: body.security_level || 'internal',
      created_by: body.created_by || null,
      updated_at: new Date().toISOString(),
    };

    const { data, error } = await client
      .from('capability_descriptions')
      .upsert(upsertData, { onConflict: 'question_id' })
      .select()
      .single();

    if (error) throw new Error(`保存失败: ${error.message}`);

    clearCache(CACHE_KEYS.KNOWLEDGE_STATS);

    const authResult = await verifyRequestRole(request);
    auditLog({
      action: 'create',
      resource: 'capability_description',
      resource_id: data?.id,
      username: authResult?.username,
      role: authResult?.role || 'admin',
      ip: getClientIp(request),
      detail: { question_id: body.question_id },
    });

    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error('保存能力说明失败:', error);
    return NextResponse.json({ success: false, error: (error as Error).message }, { status: 500 });
  }
}
