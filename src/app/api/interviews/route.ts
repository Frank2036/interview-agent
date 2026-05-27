import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { clearCache, CACHE_KEYS } from '@/lib/cache';
import { requireAdminRole } from '@/lib/auth';
import { auditLog, getClientIp } from '@/lib/audit';

// 搜索关键词最大长度
const MAX_SEARCH_LENGTH = 128;

export async function GET(request: NextRequest) {
  try {
    const client = getSupabaseClient();
    const searchParams = request.nextUrl.searchParams;
    const employeeName = searchParams.get('employeeName');
    const department = searchParams.get('department');
    const interviewDate = searchParams.get('interviewDate');

    let query = client.from('interview_records').select('*').order('created_at', { ascending: false });

    if (employeeName && employeeName.length <= MAX_SEARCH_LENGTH) {
      query = query.ilike('employee_name', `%${employeeName}%`);
    }
    if (department && department.length <= MAX_SEARCH_LENGTH) {
      query = query.ilike('department', `%${department}%`);
    }
    if (interviewDate) {
      query = query.eq('interview_date', interviewDate);
    }

    const { data, error } = await query;
    if (error) throw new Error(`查询失败: ${error.message}`);

    // 为有完整录音路径的记录添加签名URL（使用签名URL确保私有bucket也能访问）
    const recordsWithAudioUrl = await Promise.all(
      (data || []).map(async (record: Record<string, unknown>) => {
        if (record.audio_zip_path) {
          const { data: signData, error: signError } = await client.storage
            .from('interview-audios')
            .createSignedUrl(record.audio_zip_path as string, 3600);
          if (signError || !signData?.signedUrl) {
            console.error(`生成录音签名URL失败:`, signError?.message);
            return record;
          }
          return { ...record, audio_public_url: signData.signedUrl };
        }
        return record;
      })
    );

    return NextResponse.json({ success: true, data: recordsWithAudioUrl });
  } catch (error) {
    console.error('获取访谈记录失败:', error);
    return NextResponse.json({ success: false, error: (error as Error).message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const adminCheck = await requireAdminRole(request);
  if (adminCheck instanceof Response) return adminCheck;
  try {
    const client = getSupabaseClient();
    const body = await request.json();

    // 输入校验
    if (!body.employeeName || typeof body.employeeName !== 'string' || body.employeeName.trim().length === 0) {
      return NextResponse.json({ success: false, error: '员工姓名不能为空' }, { status: 400 });
    }
    if (!body.department || typeof body.department !== 'string' || body.department.trim().length === 0) {
      return NextResponse.json({ success: false, error: '部门不能为空' }, { status: 400 });
    }
    if (!body.position || typeof body.position !== 'string' || body.position.trim().length === 0) {
      return NextResponse.json({ success: false, error: '职位不能为空' }, { status: 400 });
    }
    if (!body.interviewDate || typeof body.interviewDate !== 'string') {
      return NextResponse.json({ success: false, error: '访谈日期不能为空' }, { status: 400 });
    }

    // 字段长度限制
    const MAX_NAME_LENGTH = 128;
    if (body.employeeName.length > MAX_NAME_LENGTH || body.department.length > MAX_NAME_LENGTH || body.position.length > MAX_NAME_LENGTH) {
      return NextResponse.json({ success: false, error: '字段长度超出限制' }, { status: 400 });
    }

    const { data, error } = await client
      .from('interview_records')
      .insert({
        employee_name: body.employeeName.trim(),
        department: body.department.trim(),
        position: body.position.trim(),
        interview_date: body.interviewDate,
        interviewer: typeof body.interviewer === 'string' ? body.interviewer.trim() || null : null,
        status: 'in_progress',
      })
      .select()
      .single();

    if (error) throw new Error(`创建访谈记录失败: ${error.message}`);

    auditLog({ action: 'create', resource: 'interview_records', resource_id: data?.id, username: adminCheck.username, role: adminCheck.role, ip: getClientIp(request) });
    clearCache(CACHE_KEYS.DASHBOARD);

    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error('创建访谈记录失败:', error);
    return NextResponse.json({ success: false, error: (error as Error).message }, { status: 500 });
  }
}
