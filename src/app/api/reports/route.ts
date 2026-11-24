import { NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { requireAuth, verifyRequestRole } from '@/lib/auth';
import { auditLog, getClientIp } from '@/lib/audit';

// manager 和 viewer 只能生成供应商和专家报告
const MANAGER_ALLOWED_REPORT_TYPES = ['vendor_capability', 'expert_capability'];

export async function GET(request: Request) {
  const [auth, authErr] = await requireAuth(request);
  if (authErr) return authErr;
  void auth;

  try {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('generated_reports')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      console.error('[Reports] 查询失败:', error.message);
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, data: data || [] });
  } catch (err) {
    console.error('[Reports] 查询异常:', err);
    return NextResponse.json({ success: false, error: '查询报告列表失败' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const authResult = await verifyRequestRole(request);
  if (!authResult) {
    return NextResponse.json({ error: '未登录', code: 'UNAUTHORIZED' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { report_type, title, file_path, file_format, file_size, generated_by, summary, status } = body;

    if (!report_type || !title) {
      return NextResponse.json({ success: false, error: '缺少必填字段' }, { status: 400 });
    }

    // manager 和 viewer 只能创建供应商/专家类型报告
    if ((authResult.role === 'manager' || authResult.role === 'viewer') && !MANAGER_ALLOWED_REPORT_TYPES.includes(report_type)) {
      return NextResponse.json({ success: false, error: '无权限生成此类型报告' }, { status: 403 });
    }

    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('generated_reports')
      .insert({
        report_type,
        title,
        file_path: file_path || null,
        file_format: file_format || 'xlsx',
        file_size: file_size || 0,
        generated_by: generated_by || null,
        summary: summary || null,
        status: status || 'completed',
      })
      .select()
      .single();

    if (error) {
      console.error('[Reports] 创建失败:', error.message);
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }

    auditLog({
      action: 'create',
      resource: 'generated_report',
      resource_id: data?.id,
      username: authResult.username,
      role: authResult.role,
      ip: getClientIp(request),
      detail: { report_type, title },
    });

    return NextResponse.json({ success: true, data });
  } catch (err) {
    console.error('[Reports] 创建异常:', err);
    return NextResponse.json({ success: false, error: '创建报告记录失败' }, { status: 500 });
  }
}
